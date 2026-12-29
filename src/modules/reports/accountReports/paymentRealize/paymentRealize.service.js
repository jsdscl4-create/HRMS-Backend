import {
  paymentRealizeDefaultLimit,
  paymentRealizeExportBatch,
  paymentRealizeHeadOfficeStoreId,
} from "../../../../constants/PaymentRealize.constants.js";
import { labels } from "../../../../labels/index.js";
import { round2 } from "../../../../utils/number.js";
import {
  filterReportChartAccounts,
  isReportAccountAllowed,
  reportAssignedAccountIds,
} from "../../../../utils/userAccess.js";
import { createPaymentRealizeWriter } from "./paymentRealize.export.js";
import {
  enrichPaymentRealizeRow,
  PaymentRealizeRepository,
} from "./paymentRealize.repository.js";

const repo = new PaymentRealizeRepository();

const text = (value) => String(value ?? "").trim();

const formatLedgerDate = (dateString) => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return text(dateString);
  return date
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .replace(",", "");
};

const matchesSearch = (row, search) => {
  const needle = text(search).toLowerCase();
  if (!needle) return true;
  return [
    row.voucherNo,
    row.Narration,
    row.Client,
    row.refDate,
    row.Account,
    row.OrderBooker,
    row.City,
    row.Store,
  ].some((value) => text(value).toLowerCase().includes(needle));
};

const compare = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  const left = a[sortBy];
  const right = b[sortBy];
  if (typeof left === "number" && typeof right === "number") {
    return (left - right) * dir;
  }
  if (sortBy === "date") {
    const result = String(a.dateRaw ?? "").localeCompare(String(b.dateRaw ?? ""));
    if (result) return result * dir;
  }
  const result = String(left ?? "").localeCompare(String(right ?? ""), undefined, {
    numeric: true,
    sensitivity: "base",
  });
  if (result) return result * dir;
  return String(a.voucherNo ?? "").localeCompare(String(b.voucherNo ?? ""));
};

const sumTotals = (rows) => {
  let totalCredit = 0;
  let totalDebit = 0;
  for (const row of rows) {
    totalCredit += row.rawCredit || 0;
    totalDebit += row.rawDebit || 0;
  }
  return {
    totalCredit: round2(totalCredit),
    totalDebit: round2(totalDebit),
    count: rows.length,
  };
};

export const paymentRealizeLookupsService = async (user) => {
  const [rawBankAccounts, stores] = await Promise.all([
    repo.findBankAccounts(),
    repo.findStores(),
  ]);
  const bankAccounts = filterReportChartAccounts(rawBankAccounts, user);
  return {
    bankAccounts: bankAccounts.map((account) => ({
      value: String(account._id),
      label: `${text(account.AccountName)} ${text(account.AccountCode)}`.trim(),
      AccountCode: text(account.AccountCode),
      AccountName: text(account.AccountName),
    })),
    stores: [
      {
        value: paymentRealizeHeadOfficeStoreId,
        label: "Head Office",
      },
      ...stores.map((store) => ({
        value: String(store._id),
        label: text(store.StoreName) || String(store._id),
      })),
    ],
  };
};

export const buildPaymentRealizeRows = async (filters = {}) => {
  await repo.ensureIndexes();
  const assignedIds = reportAssignedAccountIds(filters.user);
  if (
    filters.accountId &&
    assignedIds &&
    !isReportAccountAllowed(filters.accountId, filters.user)
  ) {
    return [];
  }
  const lines = (
    await repo.findRawLines({
      startDate: filters.startDate,
      endDate: filters.endDate,
      accountId: filters.accountId,
      storeId: filters.storeId,
      storeIds: filters.storeIds,
    })
  ).filter((line) => {
    if (assignedIds == null) return true;
    const accountId = String(
      line?.Account ?? line?.accountId ?? line?.account ?? "",
    ).trim();
    return !accountId || isReportAccountAllowed(accountId, filters.user);
  });

  const lookups = await repo.loadLookups(lines);
  const voucherType = filters.voucherType || "All";

  const rows = [];
  for (const line of lines) {
    const enriched = enrichPaymentRealizeRow(line, lookups);
    if (voucherType !== "All" && enriched.Status !== voucherType) continue;
    if (!matchesSearch(enriched, filters.search)) continue;
    rows.push({
      ...enriched,
      dateRaw: enriched.date,
      date: formatLedgerDate(enriched.date),
      credit:
        enriched.rawCredit > 0
          ? enriched.rawCredit.toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })
          : "",
      debit:
        enriched.rawDebit > 0
          ? enriched.rawDebit.toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })
          : "",
      amount: enriched.rawCredit || enriched.rawDebit || 0,
    });
  }

  rows.sort((a, b) => compare(a, b, filters.sortBy || "date", filters.sortDir || "asc"));
  return rows;
};

export const paymentRealizeService = async (filters = {}, user) => {
  filters = { ...filters, user };
  const page = filters.page || 1;
  const limit = filters.limit || paymentRealizeDefaultLimit;
  const [rows, account] = await Promise.all([
    buildPaymentRealizeRows(filters),
    filters.accountId && isReportAccountAllowed(filters.accountId, user)
      ? repo.findAccountById(filters.accountId)
      : null,
  ]);
  const totals = sumTotals(rows);
  const start = (page - 1) * limit;
  const pageRows = rows.slice(start, start + limit).map((row) => {
    const { dateRaw, accountId, storeId, clientId, ...publicRow } = row;
    return publicRow;
  });

  return {
    status: true,
    hasData: rows.length > 0,
    message: rows.length
      ? labels.paymentRealizeFetchedSuccessfully
      : "No payment realize rows found for the selected filters.",
    account: account
      ? {
          code: text(account.AccountCode),
          name: text(account.AccountName),
        }
      : null,
    meta: {
      companyName: labels.companyName || "Pearl Dynamics",
      reportTitle: labels.paymentRealizeReport || "Payment Realize Report",
      generatedAt: new Date().toISOString(),
      startDate: filters.startDate,
      endDate: filters.endDate,
      voucherType: filters.voucherType || "All",
      storeId: filters.storeId,
      printedBy: text(filters.printedBy),
      accountCode: account ? text(account.AccountCode) : "",
      accountName: account ? text(account.AccountName) : "",
    },
    data: pageRows,
    rows: pageRows,
    page,
    limit,
    total: rows.length,
    totals,
  };
};

export const paymentRealizeExportService = async (filters, res) => {
  const rows = await buildPaymentRealizeRows(filters);
  const totals = sumTotals(rows);
  const writer = createPaymentRealizeWriter(filters.format || "xlsx", res);
  const publicRows = rows.map((row) => {
    const { dateRaw, accountId, storeId, clientId, ...publicRow } = row;
    return publicRow;
  });

  for (let i = 0; i < publicRows.length; i += paymentRealizeExportBatch) {
    await writer.write(publicRows.slice(i, i + paymentRealizeExportBatch));
  }

  await writer.end({
    total: publicRows.length,
    totals,
    totalsRow: {
      date: "TOTAL",
      amount: totals.totalCredit,
      rawCredit: totals.totalCredit,
      credit: totals.totalCredit,
    },
  });
};
