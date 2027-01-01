import { AppError } from "../../../../errors/AppError.js";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { idOf } from "../../../../utils/objectId.js";
import { ClientLedgerRepository } from "./clientLedger.repository.js";
import { rowMatchesReportStores } from "../../../../utils/reportScope.js";
import {
  isAdvanceOrUnrealized,
  rawInvoiceKeyOf,
} from "../../../../utils/customerChequeLifecycle.js";
import {
  assertClientInUserCity,
  clientAllowedInUserCity,
  clientIdSetForUserCity,
} from "../../../../utils/userCityScope.js";

const repo = new ClientLedgerRepository();

const emptyTotals = () => ({
  debit: 0,
  credit: 0,
  balance: 0,
});

const addMoney = (acc, debit, credit) => {
  acc.debit = money(acc.debit + debit);
  acc.credit = money(acc.credit + credit);
  acc.balance = money(acc.debit - acc.credit);
};

const ensureClientAcc = (map, clientId) => {
  if (!map.has(clientId)) {
    map.set(clientId, {
      clientId,
      opening: emptyTotals(),
      periodDebit: 0,
      periodCredit: 0,
      entries: [],
    });
  }
  return map.get(clientId);
};

/** Old filter used VoucharData.Client only. */
const partyIdOfLine = (line) => idOf(line?.Client);

const cleanText = (value) => {
  const text = String(value ?? "").trim();
  if (!text || text === "undefined" || text === "null") return "";
  return text;
};

/** "undefined , 003216" → "003216" */
const cleanJoinedText = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
  return text
    .split(",")
    .map((part) => cleanText(part))
    .filter(Boolean)
    .join(", ");
};

const joinClean = (...parts) =>
  parts.map(cleanText).filter(Boolean).join(", ");

const dayBefore = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

/** Old API: Ref = ClientRef2 ?? line.Ref */
const lineRefOf = (line) =>
  cleanJoinedText(line?.ClientRef2) || cleanText(line?.Ref);

const salesFlowFromClientRef2 = (value) => {
  const text = cleanJoinedText(value);
  if (!text.includes(",")) return text;
  const parts = text.split(",");
  return cleanText(parts[parts.length - 1]);
};

const foldOpeningLines = (map, lines, clientFilter) => {
  for (const line of lines || []) {
    const clientId = partyIdOfLine(line);
    if (!clientId) continue;
    if (clientFilter && clientId !== clientFilter) continue;
    const debit = money(line.Debit);
    const credit = money(line.Credit);
    if (!debit && !credit) continue;
    addMoney(ensureClientAcc(map, clientId).opening, debit, credit);
  }
};

const foldVoucherLines = (map, vouchers, clientFilter, { asEntries, scopeFilters }) => {
  for (const voucher of vouchers || []) {
    for (const line of voucher.VoucharData || []) {
      const clientId = partyIdOfLine(line);
      if (!clientId) continue;
      if (clientFilter && clientId !== clientFilter) continue;
      if (!rowMatchesReportStores(line.store, scopeFilters)) continue;

      const debit = money(line.Debit);
      const credit = money(line.Credit);
      if (!debit && !credit) continue;

      const acc = ensureClientAcc(map, clientId);

      if (asEntries) {
        acc.periodDebit = money(acc.periodDebit + debit);
        acc.periodCredit = money(acc.periodCredit + credit);
        const lineRef = lineRefOf(line);
        acc.entries.push({
          voucherId: voucher._id,
          voucherType: voucher.VoucherType || "",
          voucherNumber: voucher.VoucherNumber || "",
          voucherDate: voucher.VoucherDate,
          ref: lineRef || cleanText(voucher.Ref),
          // Old popup: (Cheque || distributor) ? Ref : sales lookups
          chqBillNo:
            lineRef ||
            cleanText(voucher.Cheque) ||
            cleanText(voucher.ChequeNumber),
          chqBillDate: null,
          narration: cleanText(line.Narration) || cleanText(voucher.Remarks),
          accountId: idOf(line.Account) || null,
          accountName: "",
          store: line.store || null,
          clientRef2: cleanJoinedText(line.ClientRef2),
          voucherRef: cleanText(voucher.Ref),
          voucherKind: cleanText(voucher.Type),
          voucherRemarks: cleanText(voucher.Remarks),
          debit,
          credit,
        });
      } else {
        addMoney(acc.opening, debit, credit);
      }
    }
  }
};

const buildRunningEntries = (openingBalance, entries) => {
  let running = money(openingBalance);
  return entries.map((row) => {
    running = money(running + row.debit - row.credit);
    const description =
      cleanText(row.narration) ||
      cleanText(row.accountName) ||
      cleanText(row.ref);
    return {
      ...row,
      description,
      balance: running,
    };
  });
};

const clientCardFromCustomer = (doc) =>
  doc
    ? {
        _id: doc._id,
        code: doc.code || "",
        name: doc.CutomerName || "",
        phone: doc.phone || "",
        email: doc.email || "",
        address: doc.Address || "",
        salesFlowCode: doc.SalesFlowRef || doc.code || "",
        kind: "customer",
      }
    : null;

const clientCardFromDistributor = (doc) =>
  doc
    ? {
        _id: doc._id,
        code: doc.DistrbutorSystemCode || "",
        name: doc.DistrbutorName || "",
        phone: doc.MobilePhoneNo || "",
        email: doc.PrimaryEmail || "",
        address:
          joinClean(doc.Address1, doc.Address2, doc.City) ||
          cleanText(doc.Address1),
        // Old AcCode = SalesFlowRef || OldCode
        salesFlowCode:
          cleanText(doc.OldCode) ||
          cleanText(doc.DistrbutorSystemCode) ||
          cleanText(doc.DistrbutorName),
        kind: "distributor",
      }
    : null;

const clientCardFromParty = (party) => {
  if (!party?.doc) return null;
  return party.kind === "distributor"
    ? clientCardFromDistributor(party.doc)
    : clientCardFromCustomer(party.doc);
};

const buildPartyMap = async (clientIds) => {
  const customers = await repo.findCustomersByIds(clientIds);
  const found = new Set(customers.map((doc) => String(doc._id)));
  const missing = clientIds.filter((id) => !found.has(id));
  const distributors = missing.length
    ? await repo.findDistributorsByIds(missing)
    : [];

  const map = new Map();
  for (const doc of customers) {
    map.set(String(doc._id), clientCardFromCustomer(doc));
  }
  for (const doc of distributors) {
    map.set(String(doc._id), clientCardFromDistributor(doc));
  }
  return map;
};

const attachAccountNames = async (ledgers) => {
  const accountIds = [];
  for (const ledger of ledgers) {
    for (const entry of ledger.entries || []) {
      if (entry.accountId) accountIds.push(entry.accountId);
    }
  }
  const accounts = await repo.findAccountsByIds(accountIds);
  const accountMap = new Map(
    accounts.map((doc) => [
      String(doc._id),
      cleanText(doc.AccountName) || cleanText(doc.AccountCode),
    ]),
  );

  for (const ledger of ledgers) {
    ledger.entries = (ledger.entries || []).map((entry) => {
      const accountName = accountMap.get(String(entry.accountId)) || "";
      const description =
        cleanText(entry.narration) ||
        accountName ||
        cleanText(entry.ref);
      return { ...entry, accountName, description };
    });
  }
};

const isChequeClearEntry = (entry) => {
  const kind = cleanText(entry?.voucherKind).toLowerCase();
  const remarks = cleanText(entry?.voucherRemarks).toLowerCase();
  return kind === "cheque" || remarks.includes("customer cheque clear");
};

const salesInvoiceNumberFromVoucher = (entry) => {
  const number = cleanText(entry?.voucherNumber);
  if (cleanText(entry?.voucherType).toUpperCase() !== "SL") return "";
  return number.replace(/^SL/i, "");
};

const chequeInvoiceKeys = (cheque) => {
  const table = Array.isArray(cheque?.table) ? cheque.table : [];
  const grouped = Array.isArray(cheque?.grouped) ? cheque.grouped : [];
  const rows = table.length
    ? table
    : grouped.flatMap((group) =>
        Array.isArray(group?.items) ? group.items : [],
      );
  return [
    ...new Set(
      rows
        .map((row) => rawInvoiceKeyOf(row))
        .filter((key) => key && !isAdvanceOrUnrealized(key)),
    ),
  ];
};

const mergeBillParts = (...values) => {
  const seen = new Set();
  const parts = [];
  for (const value of values) {
    for (const part of String(value ?? "").split(",")) {
      const text = cleanText(part);
      if (!text || seen.has(text)) continue;
      seen.add(text);
      parts.push(text);
    }
  }
  return parts.join(", ");
};

const indexSalesInvoices = (docs = []) => {
  const map = new Map();
  for (const doc of docs) {
    const info = {
      date: cleanText(doc.SalesInvoiceDate),
      salesFlow: cleanText(doc.SalesFlowRef),
      invoice: cleanText(doc.SalesInvoice),
    };
    if (info.invoice) map.set(info.invoice, info);
    if (info.salesFlow) map.set(info.salesFlow, info);
  }
  return map;
};

const salesFlowOf = (key, salesMap) => {
  const text = cleanText(key);
  if (!text) return "";
  return salesMap.get(text)?.salesFlow || "";
};

/** Enrich CHO/BILL no + date like old ClientLedgerPopup (sales / DistSales). */
const attachChqBillDetails = async (ledgers) => {
  const distRefs = [];
  const salesRefs = [];
  const chequeCodes = [];

  for (const ledger of ledgers) {
    const isDist = ledger.client?.kind === "distributor";
    for (const entry of ledger.entries || []) {
      const ref = cleanText(entry.ref);
      if (isDist) {
        if (ref) distRefs.push(ref);
        continue;
      }
      if (ref) salesRefs.push(ref);
      if (entry.clientRef2) salesRefs.push(entry.clientRef2);
      const slNumber = salesInvoiceNumberFromVoucher(entry);
      if (slNumber) salesRefs.push(slNumber);
      if (isChequeClearEntry(entry) && entry.voucherRef) {
        chequeCodes.push(entry.voucherRef);
      }
    }
  }

  const cheques = await repo.findCustomerChequesByCodes(chequeCodes);
  const chequeMap = new Map();
  for (const cheque of cheques) {
    const code = cleanText(cheque.Code1 || cheque.code);
    if (code && !chequeMap.has(code)) chequeMap.set(code, cheque);
    salesRefs.push(...chequeInvoiceKeys(cheque));
  }

  const [distInvoices, salesInvoices] = await Promise.all([
    repo.findDistributorInvoicesByCodes(distRefs),
    repo.findSalesInvoicesByNumbers(salesRefs),
  ]);

  const distMap = new Map(
    distInvoices.map((doc) => [
      String(doc.DitributorInvoiceCode),
      cleanText(doc.InvoiceDate),
    ]),
  );
  const salesMap = indexSalesInvoices(salesInvoices);

  for (const ledger of ledgers) {
    const isDist = ledger.client?.kind === "distributor";
    ledger.entries = (ledger.entries || []).map((entry) => {
      const ref = cleanText(entry.ref);
      if (isDist) {
        return {
          ...entry,
          chqBillNo: ref || entry.chqBillNo || "",
          chqBillDate: distMap.get(ref) || entry.chqBillDate || null,
        };
      }

      const invoiceKeys = [
        ref,
        salesFlowFromClientRef2(entry.clientRef2),
        salesInvoiceNumberFromVoucher(entry),
      ];
      if (isChequeClearEntry(entry)) {
        invoiceKeys.push(
          ...chequeInvoiceKeys(chequeMap.get(cleanText(entry.voucherRef))),
        );
      }

      const salesFlows = invoiceKeys
        .map((key) => salesFlowOf(key, salesMap))
        .filter(Boolean);
      const inv =
        salesMap.get(ref) ||
        salesMap.get(salesInvoiceNumberFromVoucher(entry)) ||
        invoiceKeys.map((key) => salesMap.get(cleanText(key))).find(Boolean);
      const fromClientRef2 = salesFlowFromClientRef2(entry.clientRef2);
      return {
        ...entry,
        chqBillNo: mergeBillParts(
          cleanText(entry.chqBillNo) ||
            inv?.salesFlow ||
            fromClientRef2 ||
            ref,
          ...salesFlows,
        ),
        chqBillDate: inv?.date || entry.chqBillDate || null,
      };
    });
  }
};

export const clientLedgerReportService = async (body, user) => {
  const { startDate, endDate, client } = body;
  const allClients = client === "all";
  const clientFilter = allClients ? null : String(client);

  let selectedParty = null;
  if (!allClients) {
    selectedParty = await repo.findPartyById(clientFilter);
    if (!selectedParty) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.clientNotFound);
    }
    await assertClientInUserCity(selectedParty, user);
  }

  const cityClientIds = await clientIdSetForUserCity(user);

  const openingDoc = await repo.findOpeningForStart(startDate);
  const openingStart = openingDoc?.DateStart || null;
  const openingAsOn = dayBefore(startDate);

  const [beforeVouchers, periodVouchers] = await Promise.all([
    repo.findClientVouchersBefore({
      clientId: clientFilter,
      asOnDate: openingAsOn,
      openingStart: openingStart || undefined,
    }),
    repo.findClientVouchers({
      clientId: clientFilter,
      dateFrom: startDate,
      dateTo: endDate,
    }),
  ]);

  const map = new Map();
  if (openingDoc) {
    foldOpeningLines(map, openingDoc.ClientData, clientFilter);
  }
  foldVoucherLines(map, beforeVouchers, clientFilter, {
    asEntries: false,
    scopeFilters: body,
  });
  foldVoucherLines(map, periodVouchers, clientFilter, {
    asEntries: true,
    scopeFilters: body,
  });

  const clientIds = [...map.keys()].filter((clientId) =>
    clientAllowedInUserCity(clientId, cityClientIds),
  );
  const partyMap = await buildPartyMap(clientIds);

  const ledgers = clientIds
    .map((clientId) => {
      const acc = map.get(clientId);
      const openingBalance = money(acc.opening.balance);
      const entries = buildRunningEntries(openingBalance, acc.entries);
      const periodDebit = money(acc.periodDebit);
      const periodCredit = money(acc.periodCredit);
      const closingBalance = money(
        openingBalance + periodDebit - periodCredit,
      );

      return {
        client: partyMap.get(clientId) || {
          _id: clientId,
          code: "",
          name: "Unknown",
          phone: "",
          email: "",
          address: "",
          salesFlowCode: "",
          kind: "unknown",
        },
        // Opening row UI: only net balance (debit/credit cells blank)
        openingBalance: {
          debit: 0,
          credit: 0,
          balance: openingBalance,
        },
        openingAsOn,
        entries,
        totals: {
          debit: periodDebit,
          credit: periodCredit,
          balance: money(periodDebit - periodCredit),
          closingBalance,
        },
        entryCount: entries.length,
      };
    })
    .sort((a, b) =>
      String(a.client.name).localeCompare(String(b.client.name)),
    );

  if (!allClients && !ledgers.length) {
    ledgers.push({
      client: clientCardFromParty(selectedParty),
      openingBalance: emptyTotals(),
      openingAsOn,
      entries: [],
      totals: { ...emptyTotals(), closingBalance: 0 },
      entryCount: 0,
    });
  }

  await attachAccountNames(ledgers);
  await attachChqBillDetails(ledgers);

  const summary = ledgers.reduce(
    (acc, row) => {
      acc.totalOpening = money(acc.totalOpening + row.openingBalance.balance);
      acc.totalDebit = money(acc.totalDebit + row.totals.debit);
      acc.totalCredit = money(acc.totalCredit + row.totals.credit);
      acc.totalClosing = money(acc.totalClosing + row.totals.closingBalance);
      return acc;
    },
    {
      totalOpening: 0,
      totalDebit: 0,
      totalCredit: 0,
      totalClosing: 0,
      clientCount: 0,
    },
  );
  summary.clientCount = ledgers.length;

  const preparedBy =
    cleanText(user?.firstname) ||
    cleanText(user?.username) ||
    cleanText(user?.email) ||
    cleanText(user?.userId) ||
    "admin";

  return {
    meta: {
      companyName: "Pearl Dynamic",
      companyShortName: "PDL",
      reportTitle: labels.clientLedgerReport,
      generatedAt: new Date().toISOString(),
      startDate,
      endDate,
      openingAsOn,
      client: allClients ? "all" : clientFilter,
      openingDateStart: openingStart,
      preparedBy,
    },
    ledgers,
    summary,
  };
};
