import { dailySalesReportExportBatch } from "../../../../constants/DailySalesReport.constants.js";
import { labels } from "../../../../labels/index.js";
import { round2 } from "../../../../utils/number.js";
import { createDailySalesReportWriter } from "./dailySalesReport.export.js";
import { DailySalesReportRepository } from "./dailySalesReport.repository.js";

const repo = new DailySalesReportRepository();

const text = (value) => String(value ?? "").trim();

const emptyTotals = () => ({
  bill: 0,
  cheque: 0,
  cash: 0,
  shortage: 0,
  credit: 0,
  count: 0,
});

const enrichRow = (row, lookups, index) => {
  const customer = lookups.customerById.get(row.clientId) || {
    name: "N/A",
    code: "N/A",
  };
  const storeName = lookups.storeById.get(row.storeId) || "N/A";
  const orderBookerName =
    lookups.bookerById.get(row.orderBookerId) || "N/A";
  return {
    index,
    salesInvoice: row.salesInvoice,
    salesFlowRef: row.salesFlowRef,
    salesInvoiceDate: row.salesInvoiceDate,
    clientId: row.clientId,
    customerCode: customer.code,
    customerName: customer.name,
    storeId: row.storeId,
    storeName,
    orderBookerId: row.orderBookerId,
    orderBookerName,
    totalAmount: round2(row.totalAmount),
    chequeNumber: row.chequeNumber,
    chequeAmount: round2(row.chequeAmount),
    cashAmount: round2(row.cashAfterShortage),
    cashRaw: round2(row.cashAmount),
    cashAfterShortage: round2(row.cashAfterShortage),
    shortage: round2(row.shortage),
    creditAmount: round2(row.creditAmount),
    invoice: row.salesInvoice,
    date: row.salesInvoiceDate,
    department: storeName,
    billAmount: round2(row.totalAmount),
    chequeNo: row.chequeNumber,
    credit: round2(row.creditAmount),
  };
};

const matchesSearch = (row, search) => {
  const needle = text(search).toLowerCase();
  if (!needle) return true;
  return [
    row.salesInvoice,
    row.salesFlowRef,
    row.salesInvoiceDate,
    row.customerCode,
    row.customerName,
    row.storeName,
    row.orderBookerName,
    row.chequeNumber,
  ].some((value) => text(value).toLowerCase().includes(needle));
};

const compare = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  const left = a[sortBy];
  const right = b[sortBy];
  if (typeof left === "number" && typeof right === "number") {
    return (left - right) * dir;
  }
  const result = String(left ?? "").localeCompare(String(right ?? ""), undefined, {
    numeric: true,
    sensitivity: "base",
  });
  if (result) return result * dir;
  return (
    String(a.salesInvoiceDate).localeCompare(String(b.salesInvoiceDate)) ||
    String(a.salesInvoice).localeCompare(String(b.salesInvoice))
  );
};

const sumTotals = (rows) => {
  const totals = emptyTotals();
  for (const row of rows) {
    totals.bill += row.totalAmount;
    totals.cheque += row.chequeAmount;
    totals.cash += row.cashAfterShortage;
    totals.shortage += row.shortage;
    totals.credit += row.creditAmount;
  }
  totals.count = rows.length;
  return {
    bill: round2(totals.bill),
    cheque: round2(totals.cheque),
    cash: round2(totals.cash),
    shortage: round2(totals.shortage),
    credit: round2(totals.credit),
    count: totals.count,
    billAmount: round2(totals.bill),
    chequeAmount: round2(totals.cheque),
    cashAmount: round2(totals.cash),
    creditAmount: round2(totals.credit),
    lineCount: totals.count,
  };
};

const buildRows = async (filters) => {
  const raw = await repo.findRawRows({
    startDate: filters.startDate,
    endDate: filters.endDate,
    storeIds: filters.storeIds,
    orderBookerIds: filters.orderBookerIds,
  });
  const lookups = await repo.loadLookups(raw);
  const enriched = raw.map((row, index) => enrichRow(row, lookups, index + 1));
  const filtered = enriched.filter((row) => matchesSearch(row, filters.search));
  filtered.sort((a, b) => compare(a, b, filters.sortBy, filters.sortDir));
  filtered.forEach((row, index) => {
    row.index = index + 1;
  });
  return filtered;
};

export const dailySalesReportService = async (filters = {}) => {
  const page = filters.page || 1;
  const limit = filters.limit || 200;
  const rows = await buildRows(filters);
  const totals = sumTotals(rows);
  const start = (page - 1) * limit;
  const pageRows = rows.slice(start, start + limit);

  return {
    hasData: rows.length > 0,
    message: rows.length
      ? labels.dailySalesReportFetchedSuccessfully
      : "No daily sales data found for the selected filters.",
    meta: {
      companyName: labels.companyName || "Pearl Dynamics",
      reportTitle: labels.dailySalesReport || "Daily Sales Report",
      generatedAt: new Date().toISOString(),
      startDate: filters.startDate,
      endDate: filters.endDate,
      stores: filters.storeIds || [],
      orderBookerIds: filters.orderBookerIds || [],
    },
    data: pageRows,
    rows: pageRows,
    page,
    limit,
    total: rows.length,
    totals,
    loadformSummary: {
      cash: totals.cash,
      shortage: totals.shortage,
      credit: totals.credit,
      chequeCollected: totals.cheque,
    },
    salesSummary: {
      grossAmount: totals.bill,
      creditSale: totals.credit,
      chequeSale: totals.cheque,
      cashCollected: totals.cash,
      shortage: totals.shortage,
    },
  };
};

export const dailySalesReportExportService = async (filters, res) => {
  const rows = await buildRows(filters);
  const totals = sumTotals(rows);
  const writer = createDailySalesReportWriter(filters.format || "xlsx", res);

  for (let i = 0; i < rows.length; i += dailySalesReportExportBatch) {
    await writer.write(rows.slice(i, i + dailySalesReportExportBatch));
  }

  await writer.end({
    total: rows.length,
    totals,
    totalsRow: {
      salesInvoice: "TOTAL",
      invoice: "TOTAL",
      totalAmount: totals.bill,
      billAmount: totals.bill,
      chequeAmount: totals.cheque,
      cashAfterShortage: totals.cash,
      cashAmount: totals.cash,
      shortage: totals.shortage,
      creditAmount: totals.credit,
      credit: totals.credit,
    },
  });
};
