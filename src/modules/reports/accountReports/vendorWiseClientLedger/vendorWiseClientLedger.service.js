import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { reportScopeBlocksAll } from "../../../../utils/reportScope.js";
import {
  dayBefore,
  textOf,
  vendorWiseClientLedgerRepository as repo,
} from "./vendorWiseClientLedger.repository.js";

const voucherDateOf = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return textOf(value).slice(0, 10);
};

const extractInvoiceKey = (ref) => {
  const s = textOf(ref);
  if (!s) return "";
  if (s.includes(",")) {
    const last = s.split(",").pop().trim();
    if (last && last !== "undefined" && last !== "null") return last;
  }
  return s;
};

const ensureClient = (map, clientId) => {
  if (!map.has(clientId)) {
    map.set(clientId, {
      clientId,
      openingBalance: 0,
      movements: [],
    });
  }
  return map.get(clientId);
};

/**
 * Ready stacked ledgers for all customers under a vendor.
 * Opening = Client-Opening ClientData + vouchers yearStart→dayBefore.
 */
export const vendorWiseClientLedgerService = async (query) => {
  const { startDate, endDate, vendorId } = query;

  await repo.ensureIndexes();

  const vendor = await repo.findVendorById(vendorId);
  if (!vendor) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);
  }

  const vendorName = textOf(vendor.VendorName);
  const vendorCode = textOf(vendor.code);
  const before = dayBefore(startDate);

  const customers = reportScopeBlocksAll(query)
    ? []
    : await repo.findCustomersByVendor(vendorId);
  if (!customers.length) {
    return {
      meta: {
        startDate,
        endDate,
        dayBefore: before,
        vendorId: String(vendorId),
        vendorName,
        vendorCode,
        printedAt: new Date().toISOString(),
      },
      ledgers: [],
      totals: {
        clientCount: 0,
        opening: 0,
        debit: 0,
        credit: 0,
        closing: 0,
      },
    };
  }

  const customerById = new Map(
    customers.map((doc) => [
      String(doc._id),
      {
        clientId: String(doc._id),
        clientName: textOf(doc.CutomerName),
        clientCode: textOf(doc.code) || textOf(doc.SalesFlowRef),
        salesFlowRef: textOf(doc.SalesFlowRef),
      },
    ]),
  );
  const clientIds = [...customerById.keys()];
  const clientIdSet = new Set(clientIds);

  const openingDoc = await repo.findOpeningForStart(startDate);
  const yearStart = textOf(openingDoc?.DateStart) || startDate;

  const [beforeSums, periodRows] = await Promise.all([
    yearStart <= before
      ? repo.findClientSumRows({
          clientIds,
          dateFrom: yearStart,
          dateTo: before,
        })
      : Promise.resolve([]),
    repo.findGroupedVoucherRows({
      clientIds,
      dateFrom: startDate,
      dateTo: endDate,
    }),
  ]);

  const map = new Map();

  for (const line of openingDoc?.ClientData || []) {
    const clientId = textOf(line.Client);
    if (!clientId || !clientIdSet.has(clientId)) continue;
    const debit = money(line.Debit);
    const credit = money(line.Credit);
    if (!debit && !credit) continue;
    const acc = ensureClient(map, clientId);
    acc.openingBalance = money(acc.openingBalance + debit - credit);
  }

  for (const row of beforeSums) {
    const clientId = textOf(row.clientId);
    if (!clientId || !clientIdSet.has(clientId)) continue;
    const debit = money(row.debit);
    const credit = money(row.credit);
    if (!debit && !credit) continue;
    const acc = ensureClient(map, clientId);
    acc.openingBalance = money(acc.openingBalance + debit - credit);
  }

  const lookupKeys = [];
  for (const row of periodRows) {
    const clientId = textOf(row.clientId);
    if (!clientId || !clientIdSet.has(clientId)) continue;
    const debit = money(row.debit);
    const credit = money(row.credit);
    if (!debit && !credit) continue;

    const refKey = extractInvoiceKey(row.refNo);
    if (refKey) lookupKeys.push(refKey);
    const vn = textOf(row.voucherNo);
    if (vn.toUpperCase().startsWith("SL") && vn.length > 2) {
      lookupKeys.push(vn.slice(2));
    }

    const acc = ensureClient(map, clientId);
    acc.movements.push({
      kind: "movement",
      date: voucherDateOf(row.date),
      voucherId: textOf(row.voucherId) || null,
      voucherNo: vn,
      voucherType: textOf(row.voucherType),
      refNo: textOf(row.refNo),
      narration: textOf(row.narration),
      debit,
      credit,
      balance: 0,
      _refKey: refKey,
    });
  }

  const salesFlowMap = await repo.findSalesFlowRefs(lookupKeys);

  const ledgers = [];
  let totalOpening = 0;
  let totalDebit = 0;
  let totalCredit = 0;
  let totalClosing = 0;

  for (const clientId of clientIds) {
    const acc = map.get(clientId);
    const card = customerById.get(clientId);
    if (!acc && !card) continue;

    const openingBalance = money(acc?.openingBalance || 0);
    const movements = [...(acc?.movements || [])].sort((a, b) => {
      const byDate = String(a.date).localeCompare(String(b.date));
      if (byDate) return byDate;
      return String(a.voucherNo).localeCompare(String(b.voucherNo));
    });

    // Skip zero-activity clients (old popup parity)
    if (!openingBalance && !movements.length) continue;

    let running = openingBalance;
    let periodDebit = 0;
    let periodCredit = 0;
    const rows = [
      {
        kind: "opening",
        date: before,
        voucherId: null,
        voucherNo: "",
        voucherType: "",
        refNo: "",
        narration: `OPENING BAL. AS ON : ${before}`,
        debit: 0,
        credit: 0,
        balance: openingBalance,
      },
    ];

    for (const row of movements) {
      const vn = row.voucherNo;
      const slInv =
        vn.toUpperCase().startsWith("SL") && vn.length > 2 ? vn.slice(2) : "";
      const salesFlow =
        salesFlowMap.get(row._refKey) ||
        salesFlowMap.get(slInv) ||
        "";
      const refNo = salesFlow || row.refNo || "";

      running = money(running + row.debit - row.credit);
      periodDebit = money(periodDebit + row.debit);
      periodCredit = money(periodCredit + row.credit);

      rows.push({
        kind: "movement",
        date: row.date,
        voucherId: row.voucherId,
        voucherNo: row.voucherNo,
        voucherType: row.voucherType,
        refNo,
        narration: row.narration,
        debit: row.debit,
        credit: row.credit,
        balance: running,
      });
    }

    const closingBalance = money(openingBalance + periodDebit - periodCredit);

    ledgers.push({
      clientId,
      clientName: card?.clientName || clientId,
      clientCode: card?.clientCode || "",
      openingBalance,
      totalDebit: periodDebit,
      totalCredit: periodCredit,
      closingBalance,
      rows,
    });

    totalOpening = money(totalOpening + openingBalance);
    totalDebit = money(totalDebit + periodDebit);
    totalCredit = money(totalCredit + periodCredit);
    totalClosing = money(totalClosing + closingBalance);
  }

  ledgers.sort((a, b) =>
    String(a.clientName).localeCompare(String(b.clientName)),
  );

  return {
    meta: {
      startDate,
      endDate,
      dayBefore: before,
      yearStart,
      vendorId: String(vendorId),
      vendorName,
      vendorCode,
      printedAt: new Date().toISOString(),
    },
    ledgers,
    totals: {
      clientCount: ledgers.length,
      opening: totalOpening,
      debit: totalDebit,
      credit: totalCredit,
      closing: totalClosing,
    },
  };
};
