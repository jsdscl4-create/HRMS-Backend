import { AppError } from "../../../../errors/AppError.js";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { asNum, round2 } from "../../../../utils/number.js";
import { idOf } from "../../../../utils/objectId.js";
import {
  softStoreId,
  storeLedgerRepository as repo,
} from "./storeLedger.repository.js";

const money = (value) => round2(asNum(value));

const emptyTotals = () => ({
  totalCredit: 0,
  totalDebit: 0,
  netAmount: 0,
  totalRecords: 0,
  count: 0,
  creditAmount: 0,
  debitAmount: 0,
});

const sumTotals = (rows) => {
  let totalCredit = 0;
  let totalDebit = 0;
  for (const row of rows) {
    totalCredit += money(row.creditAmount);
    totalDebit += money(row.debitAmount);
  }
  totalCredit = money(totalCredit);
  totalDebit = money(totalDebit);
  const netAmount = money(totalCredit - totalDebit);
  const count = rows.length;
  return {
    totalCredit,
    totalDebit,
    netAmount,
    totalRecords: count,
    count,
    creditAmount: totalCredit,
    debitAmount: totalDebit,
  };
};

/**
 * Store Ledger — BR/CR voucher lines + unposted receipts,
 * enriched by SalesInvoice store / client (invoice store wins).
 */
export const storeLedgerReportService = async (filters = {}) => {
  const t0 = Date.now();
  const { startDate, endDate, storeIds = [] } = filters;

  if (!startDate || !endDate) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.storeLedgerDatesRequired,
    );
  }

  // Fire-and-forget index ensure; do not block first response on index build.
  repo.ensureIndexes().catch(() => {});

  const [vouchers, receipts] = await Promise.all([
    repo.aggregateVoucherLines(startDate, endDate),
    repo.aggregateReceiptLines(startDate, endDate),
  ]);

  let rows = vouchers.concat(receipts);
  if (!rows.length) {
    return {
      rows: [],
      totals: emptyTotals(),
      meta: { ms: Date.now() - t0 },
    };
  }

  const invoiceNos = [
    ...new Set(
      rows
        .map((row) => String(row.ClientRef2 ?? "").trim())
        .filter(Boolean),
    ),
  ];

  const invoices = await repo.findInvoicesByNumbers(invoiceNos);
  const invByNo = new Map(
    invoices.map((inv) => [String(inv.SalesInvoice), inv]),
  );

  const storeIdStrs = [
    ...new Set(
      invoices
        .map((inv) => softStoreId(inv.Store))
        .filter(Boolean),
    ),
  ];
  const stores = await repo.findStoresByIds(storeIdStrs);
  const storeNameById = new Map(
    stores.map((store) => [String(store._id), store.StoreName || ""]),
  );

  const clientIds = [
    ...new Set(rows.map((row) => idOf(row.Client)).filter(Boolean)),
  ];
  const customers = await repo.findCustomersByIds(clientIds);
  const customerById = new Map(
    customers.map((customer) => [String(customer._id), customer]),
  );

  const storeFilterSet = new Set(
    (storeIds || []).map((id) => softStoreId(id)).filter(Boolean),
  );

  rows = rows.map((row) => {
    const invoiceKey = String(row.ClientRef2 ?? "").trim();
    const inv = invByNo.get(invoiceKey);
    const invoiceStoreId = inv?.Store != null ? softStoreId(inv.Store) : "";
    const storeName = storeNameById.get(invoiceStoreId) || "";
    const clientId = idOf(row.Client);
    const customer = customerById.get(clientId);
    const creditAmount = money(row.Credit);
    const debitAmount = money(row.Debit);
    const invoiceNumber =
      inv?.SalesInvoice || row.ClientRef2 || "";
    const salesFlowRef = inv?.SalesFlowRef || "";
    const invoiceDate = inv?.SalesInvoiceDate
      ? String(inv.SalesInvoiceDate).slice(0, 10)
      : "";
    const clientName = customer?.CutomerName || "";
    const clientRef = customer?.SalesFlowRef || "";
    const displayStore = storeName || String(row.store || "0");

    return {
      Account: row.Account,
      VoucherNumber: row.VoucherNumber,
      status: row.status,
      VoucherDate: row.VoucherDate,
      Client: clientId,
      Credit: creditAmount,
      Debit: debitAmount,
      ClientRef2: row.ClientRef2 || "",
      Narration: row.Narration || "",
      Chq: row.Chq || "",
      VoucherType: row.VoucherType,
      Type: "StoreLedger",
      store: displayStore,
      source: row.source,
      SalesInvoice: invoiceNumber,
      SaleInvoice: invoiceNumber,
      SalesFlowRef: salesFlowRef,
      SalesInvoiceDate: invoiceDate,
      invoiceStoreId,
      storeName: storeName || displayStore,

      // FE-friendly camelCase
      voucherNumber: row.VoucherNumber || "",
      voucherDate: row.VoucherDate || "",
      voucherType: row.VoucherType || "",
      clientId,
      clientName,
      clientRef,
      invoiceNumber,
      salesFlowRef: salesFlowRef || invoiceKey,
      invoiceDate,
      narration: row.Narration || "",
      creditAmount,
      debitAmount,
      netAmount: money(creditAmount - debitAmount),
      storeId: invoiceStoreId,
      chq: row.Chq || "",
    };
  });

  if (storeFilterSet.size) {
    rows = rows.filter((row) =>
      storeFilterSet.has(String(row.invoiceStoreId || "")),
    );
  }

  rows.sort((a, b) => {
    const byDate = String(a.voucherDate || "").localeCompare(
      String(b.voucherDate || ""),
    );
    if (byDate !== 0) return byDate;
    return String(a.voucherNumber || "").localeCompare(
      String(b.voucherNumber || ""),
    );
  });

  rows = rows.map((row, index) => ({
    ...row,
    index: index + 1,
  }));

  const storeNames = [
    ...new Set(rows.map((row) => row.storeName).filter(Boolean)),
  ];

  return {
    rows,
    totals: sumTotals(rows),
    meta: {
      ms: Date.now() - t0,
      storeNames,
      storeName: storeNames.join(", "),
    },
  };
};
