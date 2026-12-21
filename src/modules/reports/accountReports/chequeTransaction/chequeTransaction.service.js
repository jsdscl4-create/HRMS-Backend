import {
  chequeTransactionDefaultLimit,
  chequeTransactionExportBatch,
  isBouncedStatus,
  isRealizedStatus,
  statusMatchesFilter,
} from "../../../../constants/ChequeTransaction.constants.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { createChequeTransactionWriter } from "./chequeTransaction.export.js";
import {
  ChequeTransactionRepository,
  textOf,
} from "./chequeTransaction.repository.js";

const repo = new ChequeTransactionRepository();

const formatLedgerDate = (dateString) => {
  const raw = textOf(dateString).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .replace(",", "");
};

const sortFieldForDateType = (dateType) => {
  if (dateType === "RealizeDate") return "realizeDateRaw";
  if (dateType === "DepositOrReturn") return "depositOrReturnDateRaw";
  if (dateType === "RecOrRejectDate") return "recOrRejectDateRaw";
  return "chqDateRaw";
};

const matchesSearch = (row, search) => {
  const needle = textOf(search).toLowerCase();
  if (!needle) return true;
  return [
    row.customerName,
    row.customerCode,
    row.chqNumber,
    row.invoice,
    row.invoices,
    row.salesFlowRef,
    row.bank,
    row.storeName,
    row.status,
    row.orderBooker,
    row.rcvdCode,
  ].some((value) => textOf(value).toLowerCase().includes(needle));
};

const compare = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  const rawKey = `${sortBy}Raw`;
  if (a[rawKey] != null || b[rawKey] != null) {
    const result = String(a[rawKey] ?? "").localeCompare(String(b[rawKey] ?? ""));
    if (result) return result * dir;
  }
  if (typeof a[sortBy] === "number" && typeof b[sortBy] === "number") {
    return (a[sortBy] - b[sortBy]) * dir;
  }
  const result = String(a[sortBy] ?? "").localeCompare(
    String(b[sortBy] ?? ""),
    undefined,
    { numeric: true, sensitivity: "base" },
  );
  if (result) return result * dir;
  return String(a.chqNumber ?? "").localeCompare(String(b.chqNumber ?? ""));
};

const enrichLine = (line, lookups) => {
  const customer = lookups.customerById.get(line.customerId);
  const invoice = lookups.invoiceByNumber.get(line.invoice);
  const storeId =
    line.storeId ||
    (invoice?.Store ? String(invoice.Store) : "");
  const store = storeId ? lookups.storeById.get(storeId) : null;
  // bankId = deposit/main bank (group.Bank). COA lookup only for mainBank.
  const mainBankAccount = line.bankId
    ? lookups.accountById.get(line.bankId)
    : null;
  const bookerId = invoice?.OrderBooker ? String(invoice.OrderBooker) : "";
  const booker = bookerId ? lookups.bookerById.get(bookerId) : null;

  // BANK column = cheque bank name from item only — never deposit COA.
  const bank = textOf(line.bankNameRaw) || "N/A";
  const mainBank =
    textOf(mainBankAccount?.AccountName) ||
    (line.bankId && !/^[a-fA-F0-9]{24}$/.test(line.bankId)
      ? textOf(line.bankId)
      : "") ||
    "N/A";

  const storeName = textOf(store?.StoreName) || (storeId ? "" : "N/A");

  return {
    id: `${line.docId}:${line.chqNumber}:${line.invoice}`,
    docId: line.docId,
    rcvdCode: line.rcvdCode,
    customerId: line.customerId,
    customerName:
      textOf(customer?.CutomerName) || textOf(customer?.CustomerName),
    customerCode: textOf(customer?.code),
    salesFlowRef: textOf(invoice?.SalesFlowRef) || line.invoice,
    invoice: line.invoice,
    chqNumber: line.chqNumber,
    bank,
    mainBank,
    amount: money(line.amount),
    status: line.status,
    storeId,
    storeName: storeName || "N/A",
    chqDateRaw: line.chqDate,
    recOrRejectDateRaw: line.recOrRejectDate,
    realizeDateRaw: line.realizeDate,
    depositOrReturnDateRaw: line.depositOrReturnDate,
    chqDate: formatLedgerDate(line.chqDate),
    recOrRejectDate: formatLedgerDate(line.recOrRejectDate),
    realizeDate: formatLedgerDate(line.realizeDate),
    depositOrReturnDate: formatLedgerDate(line.depositOrReturnDate),
    orderBooker:
      textOf(booker?.OrderBookerName) || textOf(booker?.name) || "",
    remarks: line.remarks,
  };
};

/** Legacy store filter: match selected store OR keep unresolved (N/A) rows. */
const matchesStoreFilter = (row, storeId, storeName, storeIds) => {
  const scoped = Array.isArray(storeIds)
    ? storeIds.map(textOf).filter(Boolean)
    : [];
  if (scoped.length) {
    const rowId = textOf(row.storeId);
    const rowName = textOf(row.storeName);
    return scoped.includes(rowId) || scoped.includes(rowName);
  }
  const filterId = textOf(storeId);
  const filterName = textOf(storeName);
  if (!filterId && !filterName) return true;

  const rowId = textOf(row.storeId);
  const rowName = textOf(row.storeName);
  const idMatch = Boolean(filterId) && (rowId === filterId || rowName === filterId);
  const labelMatch =
    Boolean(filterName) &&
    filterName.toLowerCase() !== "all stores" &&
    rowName === filterName;
  const unresolved =
    !rowId &&
    (!rowName || rowName === "N/A" || rowName === "Store Not Found");

  return idMatch || labelMatch || unresolved;
};

const mergeRows = (rows) => {
  const map = new Map();
  for (const row of rows) {
    const key = textOf(row.chqNumber) || row.id;
    if (!map.has(key)) {
      map.set(key, {
        ...row,
        id: `merge:${key}`,
        amount: money(row.amount),
        invoices: row.invoice ? [row.invoice] : [],
      });
      continue;
    }
    const current = map.get(key);
    current.amount = money(current.amount + row.amount);
    if (row.invoice && !current.invoices.includes(row.invoice)) {
      current.invoices.push(row.invoice);
    }
    if (!current.customerName && row.customerName) {
      current.customerName = row.customerName;
      current.customerCode = row.customerCode;
      current.customerId = row.customerId;
    }
    if (!current.bank || current.bank === "N/A") current.bank = row.bank;
    if (!current.mainBank || current.mainBank === "N/A") {
      current.mainBank = row.mainBank;
    }
    if (!current.status && row.status) current.status = row.status;
    if (!current.orderBooker && row.orderBooker) {
      current.orderBooker = row.orderBooker;
    }
    if (!current.storeName) {
      current.storeName = row.storeName;
      current.storeId = row.storeId;
    }
    // Prefer earliest date fields when merging
    for (const field of [
      "chqDateRaw",
      "recOrRejectDateRaw",
      "realizeDateRaw",
      "depositOrReturnDateRaw",
    ]) {
      if (
        row[field] &&
        (!current[field] || String(row[field]) < String(current[field]))
      ) {
        current[field] = row[field];
      }
    }
  }

  return [...map.values()].map((row) => {
    const invoices = row.invoices || [];
    const joined = invoices.join(", ");
    return {
      ...row,
      invoice: joined,
      invoices: joined,
      salesFlowRef: joined || row.salesFlowRef,
      chqDate: formatLedgerDate(row.chqDateRaw),
      recOrRejectDate: formatLedgerDate(row.recOrRejectDateRaw),
      realizeDate: formatLedgerDate(row.realizeDateRaw),
      depositOrReturnDate: formatLedgerDate(row.depositOrReturnDateRaw),
    };
  });
};

const sumTotals = (rows) => {
  let totalAmount = 0;
  let realizedCheques = 0;
  let bouncedCheques = 0;
  for (const row of rows) {
    totalAmount = money(totalAmount + (Number(row.amount) || 0));
    if (isRealizedStatus(row.status)) realizedCheques += 1;
    if (isBouncedStatus(row.status)) bouncedCheques += 1;
  }
  return {
    totalAmount,
    totalCheques: rows.length,
    realizedCheques,
    bouncedCheques,
  };
};

export const chequeTransactionLookupsService = async () => {
  const [stores, years] = await Promise.all([
    repo.findStores(),
    repo.findYears(),
  ]);
  return {
    stores: stores.map((store) => ({
      value: String(store._id),
      label: textOf(store.StoreName) || String(store._id),
    })),
    years: years
      .map((year) => {
        const dateFrom = textOf(year.DateStart).slice(0, 10);
        const dateTo = textOf(year.DateEnd).slice(0, 10);
        if (!dateFrom || !dateTo) return null;
        return {
          value: dateFrom,
          label: `${dateFrom} to ${dateTo}`,
          dateFrom,
          dateTo,
        };
      })
      .filter(Boolean),
  };
};

export const buildChequeTransactionRows = async (filters = {}) => {
  await repo.ensureIndexes();
  const lines = await repo.findRawLines({
    startDate: filters.startDate,
    endDate: filters.endDate,
    dateType: filters.dateType || "ChqDate",
  });
  const lookups = await repo.loadLookups(lines);

  let rows = [];
  for (const line of lines) {
    const enriched = enrichLine(line, lookups);
    if (!statusMatchesFilter(enriched.status, filters.status)) continue;
    if (!matchesStoreFilter(enriched, filters.storeId, filters.storeName, filters.storeIds)) {
      continue;
    }
    if (!matchesSearch(enriched, filters.search)) continue;
    rows.push(enriched);
  }

  if (filters.merge) {
    rows = mergeRows(rows);
    if (filters.search) {
      rows = rows.filter((row) => matchesSearch(row, filters.search));
    }
  }

  const dateSort = sortFieldForDateType(filters.dateType || "ChqDate");
  const sortBy =
    filters.sortBy && filters.sortBy !== "chqDate"
      ? filters.sortBy
      : dateSort.replace(/Raw$/, "");
  const effectiveSort =
    sortBy === "chqDate" ||
    sortBy === "realizeDate" ||
    sortBy === "recOrRejectDate" ||
    sortBy === "depositOrReturnDate"
      ? `${sortBy}Raw`
      : sortBy;

  rows.sort((a, b) =>
    compare(
      a,
      b,
      effectiveSort.endsWith("Raw") ? effectiveSort.replace(/Raw$/, "") : sortBy,
      filters.sortDir || "asc",
    ),
  );

  // Ensure date-type default sort uses raw YYYY-MM-DD
  if (!filters.sortBy || filters.sortBy === "chqDate") {
    const key = dateSort;
    rows.sort((a, b) => {
      const dir = (filters.sortDir || "asc") === "desc" ? -1 : 1;
      const result = String(a[key] ?? "").localeCompare(String(b[key] ?? ""));
      if (result) return result * dir;
      return String(a.chqNumber ?? "").localeCompare(String(b.chqNumber ?? ""));
    });
  }

  return rows;
};

const publicRow = (row) => {
  const {
    chqDateRaw,
    recOrRejectDateRaw,
    realizeDateRaw,
    depositOrReturnDateRaw,
    ...rest
  } = row;
  return rest;
};

export const chequeTransactionService = async (filters = {}) => {
  const page = filters.page || 1;
  const limit = filters.limit || chequeTransactionDefaultLimit;
  const rows = await buildChequeTransactionRows(filters);
  const totals = sumTotals(rows);
  const start = (page - 1) * limit;
  const pageRows = rows.slice(start, start + limit).map(publicRow);

  return {
    status: true,
    hasData: rows.length > 0,
    message: rows.length
      ? labels.chequeTransactionFetchedSuccessfully
      : "No cheque transaction rows found for the selected filters.",
    period: {
      startDate: filters.startDate,
      endDate: filters.endDate,
    },
    dateType: filters.dateType || "ChqDate",
    storeId: filters.storeId || null,
    statusFilter: filters.status || "All",
    merge: Boolean(filters.merge),
    meta: {
      companyName: labels.companyName || "Pearl Dynamics",
      reportTitle: labels.chequeTransactionReport || "Cheque Transaction Report",
      generatedAt: new Date().toISOString(),
      startDate: filters.startDate,
      endDate: filters.endDate,
      dateType: filters.dateType || "ChqDate",
      status: filters.status || "All",
      merge: Boolean(filters.merge),
      printedBy: textOf(filters.printedBy),
    },
    rows: pageRows,
    data: pageRows,
    page,
    limit,
    total: rows.length,
    totals,
  };
};

export const chequeTransactionExportService = async (filters, res) => {
  const rows = await buildChequeTransactionRows(filters);
  const totals = sumTotals(rows);
  const writer = createChequeTransactionWriter(filters.format || "xlsx", res);
  const publicRows = rows.map(publicRow);

  for (let i = 0; i < publicRows.length; i += chequeTransactionExportBatch) {
    await writer.write(publicRows.slice(i, i + chequeTransactionExportBatch));
  }

  await writer.end({
    total: publicRows.length,
    totals,
    totalsRow: {
      customerName: "TOTAL",
      amount: totals.totalAmount,
    },
    meta: {
      startDate: filters.startDate,
      endDate: filters.endDate,
      dateType: filters.dateType,
      status: filters.status,
      merge: filters.merge,
      printedBy: filters.printedBy,
    },
  });
};
