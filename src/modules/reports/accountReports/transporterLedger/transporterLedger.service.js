import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { reportScopeBlocksAll } from "../../../../utils/reportScope.js";
import { transporterLedgerRepository as repo } from "./transporterLedger.repository.js";

const cleanText = (value) => {
  const text = String(value ?? "").trim();
  if (!text || text === "undefined" || text === "null") return "";
  return text;
};

const voucherDateOf = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(value ?? "").trim().slice(0, 10);
};

const dayBefore = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

const amountOf = (value) => money(value);

const shiftYear = (day, deltaYears) => {
  const [y, m, d] = String(day)
    .slice(0, 10)
    .split("-")
    .map(Number);
  if (!y || !m || !d) return "";
  return `${y + deltaYears}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

/**
 * Old TransporterLedgerPopup opening = ONLY Type "VoucherBefore" lines.
 * Old BE window was hardcoded $gte "2025-07-01" → dayBefore (previous FY),
 * and FE ignored Transporter-Opening TransporterData entirely.
 *
 * Derive the same window without a hardcode:
 * covering FY DateStart (e.g. 2026-07-01) → prior FY start (2025-07-01).
 */
const resolveBeforeFrom = (openingDoc, startDate) => {
  const coveringStart = cleanText(openingDoc?.DateStart);
  if (coveringStart) {
    const prior = shiftYear(coveringStart, -1);
    if (prior && prior <= dayBefore(startDate)) return prior;
  }
  // No covering opening: Pakistan FY Jul–Jun relative to startDate
  const y = Number(String(startDate).slice(0, 4));
  const month = Number(String(startDate).slice(5, 7));
  if (!y || !month) return startDate;
  if (month >= 7) return `${y - 1}-07-01`;
  return `${y - 2}-07-01`;
};

/** DSL0123 / DSLxxx → invoice code after first 3 chars (old popup). */
const distributorInvoiceCodeFromVoucher = (voucherNo = "") => {
  const text = cleanText(voucherNo);
  if (text.length <= 3) return "";
  const upper = text.toUpperCase();
  if (upper.startsWith("DSL") || upper.startsWith("DSI") || upper.startsWith("DI")) {
    return text.slice(3);
  }
  return "";
};

const enrichWithDc = async (rows) => {
  const invoiceCodes = [];
  for (const row of rows) {
    const code = distributorInvoiceCodeFromVoucher(row.voucherNo);
    if (code) invoiceCodes.push(code);
  }
  if (!invoiceCodes.length) return rows;

  const invoices = await repo.findDistributorInvoicesByCodes(invoiceCodes);
  const invoiceByCode = new Map(
    invoices.map((doc) => [
      String(doc.DitributorInvoiceCode),
      {
        dcNumber: cleanText(doc.DcNumber),
        invoiceDate: cleanText(doc.InvoiceDate),
      },
    ]),
  );

  const dcCodes = [
    ...new Set(
      [...invoiceByCode.values()]
        .map((item) => item.dcNumber)
        .filter(Boolean),
    ),
  ];
  const dcs = await repo.findDcsByCodes(dcCodes);
  const dcByCode = new Map(
    dcs.map((doc) => [
      String(doc.DCCode),
      {
        bilty: cleanText(doc.BiltyNumber),
        dcDate: cleanText(doc.DCDate),
        dcCode: cleanText(doc.DCCode),
      },
    ]),
  );

  return rows.map((row) => {
    const invCode = distributorInvoiceCodeFromVoucher(row.voucherNo);
    const inv = invCode ? invoiceByCode.get(invCode) : null;
    const dc = inv?.dcNumber ? dcByCode.get(inv.dcNumber) : null;
    if (!dc && !inv) return row;

    const description =
      (dc?.dcCode ? `DC${dc.dcCode}` : "") ||
      row.description;
    const refNo =
      cleanText(row.refNo) ||
      dc?.bilty ||
      cleanText(row.cheque) ||
      "";
    const refDate =
      cleanText(row.refDate) ||
      dc?.dcDate ||
      inv?.invoiceDate ||
      "";

    return {
      ...row,
      description: description || row.description,
      refNo,
      refDate,
    };
  });
};

/**
 * Detail ledger for one transporter.
 * Opening parity with old popup: Σ(Debit−Credit) of voucher lines in
 * [priorFYStart → dayBefore] — not TransporterData (old FE ignored it).
 */
export const transporterLedgerDetailService = async (query) => {
  const { startDate, endDate, transporterId } = query;
  if (reportScopeBlocksAll(query)) {
    return {
      meta: {
        startDate,
        endDate,
        printedAt: new Date().toISOString(),
      },
      rows: [],
      totals: { debit: 0, credit: 0, closing: 0 },
    };
  }

  await repo.ensureIndexes();

  const transporter = await repo.findTransporterById(transporterId);
  if (!transporter) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transporterNotFound);
  }

  const transporterName = cleanText(transporter.TransporterName);
  const transporterCode =
    cleanText(transporter.code) || cleanText(transporter.OldCode);
  const before = dayBefore(startDate);

  const openingDoc = await repo.findOpeningForStart(startDate);
  const beforeFrom = resolveBeforeFrom(openingDoc, startDate);

  const beforeSums = await repo.findTransporterSums({
    from: beforeFrom,
    to: before,
    transporterId,
  });
  const openingBalance = money(
    amountOf(beforeSums.Debit) - amountOf(beforeSums.Credit),
  );

  const lines = await repo.findPeriodLines({
    startDate,
    endDate,
    transporterId,
  });

  let totalDebit = 0;
  let totalCredit = 0;
  let running = openingBalance;
  const movementRows = [];

  for (const line of lines) {
    const debit = amountOf(line.Debit);
    const credit = amountOf(line.Credit);
    if (!debit && !credit) continue;

    totalDebit = money(totalDebit + debit);
    totalCredit = money(totalCredit + credit);
    running = money(running + debit - credit);

    movementRows.push({
      kind: "movement",
      date: voucherDateOf(line.date),
      voucherId: cleanText(line.voucherId),
      voucherNo: cleanText(line.voucherNo),
      voucherType: cleanText(line.voucherType),
      refNo:
        cleanText(line.Cheque) ||
        cleanText(line.Ref) ||
        "",
      refDate: cleanText(line.ChequeDate),
      cheque: cleanText(line.Cheque),
      description: cleanText(line.Narration),
      debit,
      credit,
      balance: running,
    });
  }

  const enriched = await enrichWithDc(movementRows);

  // Recompute running after enrich (order unchanged)
  running = openingBalance;
  for (const row of enriched) {
    running = money(running + row.debit - row.credit);
    row.balance = running;
    delete row.cheque;
  }

  const openingRow = {
    kind: "opening",
    date: before,
    voucherId: null,
    voucherNo: "",
    voucherType: "",
    refNo: "",
    refDate: "",
    description: `OPENING BAL. AS ON : ${before}`,
    debit: 0,
    credit: 0,
    balance: openingBalance,
  };

  return {
    meta: {
      startDate,
      endDate,
      dayBefore: before,
      beforeFrom,
      transporterId: String(transporterId),
      transporterName,
      transporterCode,
      printedAt: new Date().toISOString(),
    },
    openingBalance,
    rows: [openingRow, ...enriched],
    totals: {
      debit: totalDebit,
      credit: totalCredit,
      closing: money(openingBalance + totalDebit - totalCredit),
    },
  };
};

/**
 * Show-all balance summary — one pass, no N+1.
 * Opening uses same prior-FY voucher window as detail (old popup parity).
 */
export const transporterLedgerSummaryService = async (query) => {
  const { startDate, endDate } = query;
  if (reportScopeBlocksAll(query)) {
    return {
      meta: {
        startDate,
        endDate,
        dayBefore: "",
        beforeFrom: "",
        printedAt: new Date().toISOString(),
      },
      rows: [],
      totals: { opening: 0, debit: 0, credit: 0, balance: 0 },
    };
  }

  await repo.ensureIndexes();

  const before = dayBefore(startDate);
  const [transporters, openingDoc] = await Promise.all([
    repo.findAllTransporters(),
    repo.findOpeningForStart(startDate),
  ]);
  const beforeFrom = resolveBeforeFrom(openingDoc, startDate);

  const allTransporterIds = transporters.map((doc) => String(doc._id));
  const [beforeGroups, periodGroups] = await Promise.all([
    repo.findTransporterSums({
      from: beforeFrom,
      to: before,
      transporterIds: allTransporterIds,
    }),
    repo.findTransporterSums({
      from: startDate,
      to: endDate,
      transporterIds: allTransporterIds,
    }),
  ]);

  const beforeMap = new Map();
  for (const row of beforeGroups || []) {
    const id = cleanText(row._id);
    if (!id) continue;
    beforeMap.set(id, {
      debit: amountOf(row.Debit),
      credit: amountOf(row.Credit),
    });
  }
  const periodMap = new Map();
  for (const row of periodGroups || []) {
    const id = cleanText(row._id);
    if (!id) continue;
    periodMap.set(id, {
      debit: amountOf(row.Debit),
      credit: amountOf(row.Credit),
    });
  }

  const rows = [];
  let totalOpening = 0;
  let totalDebit = 0;
  let totalCredit = 0;
  let totalBalance = 0;

  for (const doc of transporters) {
    const id = String(doc._id);
    const beforeAmt = beforeMap.get(id) || { debit: 0, credit: 0 };
    const periodAmt = periodMap.get(id) || { debit: 0, credit: 0 };
    const opening = money(beforeAmt.debit - beforeAmt.credit);
    const debit = money(periodAmt.debit);
    const credit = money(periodAmt.credit);
    const balance = money(opening + debit - credit);

    if (!opening && !debit && !credit) continue;

    rows.push({
      transporterId: id,
      transporterName: cleanText(doc.TransporterName),
      transporterCode: cleanText(doc.code) || cleanText(doc.OldCode),
      opening,
      debit,
      credit,
      balance,
    });

    totalOpening = money(totalOpening + opening);
    totalDebit = money(totalDebit + debit);
    totalCredit = money(totalCredit + credit);
    totalBalance = money(totalBalance + balance);
  }

  rows.sort((a, b) =>
    String(a.transporterName).localeCompare(String(b.transporterName)),
  );

  return {
    meta: {
      startDate,
      endDate,
      dayBefore: before,
      beforeFrom,
      printedAt: new Date().toISOString(),
    },
    rows,
    totals: {
      opening: totalOpening,
      debit: totalDebit,
      credit: totalCredit,
      balance: totalBalance,
    },
  };
};
