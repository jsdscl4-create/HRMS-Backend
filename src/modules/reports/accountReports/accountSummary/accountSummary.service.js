import {
  accountSummaryDefaultLimit,
  normalizeAccountSummaryStage,
  stageNumberOf,
} from "../../../../constants/AccountSummary.constants.js";
import { money } from "../../../../utils/number.js";
import { filterReportChartAccounts } from "../../../../utils/userAccess.js";
import { resolveVoucherAmount } from "../../../../utils/voucherAmount.js";
import { AccountSummaryRepository } from "./accountSummary.repository.js";

const repo = new AccountSummaryRepository();

const dayBefore = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

const textOf = (value) => String(value ?? "").trim();

const normalizeStoreId = (value) => {
  const s = value == null ? "" : String(value).trim();
  if (!s || s === "0" || s === "null" || s === "undefined") return "0";
  return s;
};

const compareRows = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  const left = a?.[sortBy];
  const right = b?.[sortBy];
  if (typeof left === "number" || typeof right === "number") {
    return (Number(left) - Number(right)) * dir;
  }
  return (
    String(left ?? "").localeCompare(String(right ?? ""), undefined, {
      numeric: true,
      sensitivity: "base",
    }) * dir
  );
};

const matchesSearch = (row, search) => {
  const q = textOf(search).toLowerCase();
  if (!q) return true;
  return (
    String(row.accountCode || "")
      .toLowerCase()
      .includes(q) ||
    String(row.accountName || "")
      .toLowerCase()
      .includes(q)
  );
};

/**
 * Shared Account Summary math (legacy GernalLager popup summarize):
 * Opening = (year AccountsData + before-period) Debit−Credit, round 2
 * Debit/Credit = period voucher sums
 * Balance = Opening + Debit − Credit, round 2
 */
export const buildAccountSummaryRows = async (filters = {}) => {
  await repo.ensureIndexes();

  const startDate = textOf(filters.startDate);
  const endDate = textOf(filters.endDate);
  const stage = normalizeAccountSummaryStage(filters.stage);
  const stageNumber = stageNumberOf(stage);
  const fromAccountCode = textOf(filters.fromAccountCode);
  const toAccountCode = textOf(filters.toAccountCode);
  const storeIds = Array.isArray(filters.storeIds)
    ? filters.storeIds.map(String).filter(Boolean)
    : [];
  const includeZeroAccounts = Boolean(filters.includeZeroAccounts);

  const accounts = filterReportChartAccounts(
    await repo.findAccounts({
      stageNumber,
      fromAccountCode,
      toAccountCode,
    }),
    filters.user,
  );

  if (!accounts.length) {
    return {
      rows: [],
      totals: {
        opening: 0,
        debit: 0,
        credit: 0,
        balance: 0,
        accountCount: 0,
      },
      meta: {
        startDate,
        endDate,
        stage,
        fromAccountCode,
        toAccountCode,
        storeIds,
        printedBy: textOf(filters.printedBy),
      },
    };
  }

  const accountIds = accounts.map((acc) => String(acc._id));
  const accountSet = new Set(accountIds);
  const coaById = new Map(
    accounts.map((acc) => [String(acc._id), acc]),
  );

  const firstOpening = await repo.findOpeningForStart(startDate);
  const fyStart = firstOpening?.DateStart || startDate;
  const before = dayBefore(startDate);

  const [beforeAgg, periodAgg] = await Promise.all([
    before >= fyStart
      ? repo.sumByAccount({
          from: fyStart,
          to: before,
          accountIds,
          storeIds,
        })
      : Promise.resolve([]),
    repo.sumByAccount({
      from: startDate,
      to: endDate,
      accountIds,
      storeIds,
    }),
  ]);

  const openingMap = new Map();
  const openingRows = Array.isArray(firstOpening?.AccountsData)
    ? firstOpening.AccountsData
    : firstOpening?.AccountsData
      ? Object.values(firstOpening.AccountsData)
      : [];

  for (const item of openingRows) {
    const accountId = String(item?.Account || "").trim();
    if (!accountId || !accountSet.has(accountId)) continue;
    const store = normalizeStoreId(item?.store ?? item?.Store ?? "0");
    if (storeIds.length && !storeIds.map(String).includes(store)) continue;

    const debit = resolveVoucherAmount(item?.Debit);
    const credit = resolveVoucherAmount(item?.Credit);
    if (!debit && !credit) continue;

    const prev = openingMap.get(accountId) || { Debit: 0, Credit: 0 };
    prev.Debit += debit;
    prev.Credit += credit;
    openingMap.set(accountId, prev);
  }

  for (const row of beforeAgg || []) {
    const accountId = String(row._id || "").trim();
    if (!accountId || !accountSet.has(accountId)) continue;
    const prev = openingMap.get(accountId) || { Debit: 0, Credit: 0 };
    prev.Debit += resolveVoucherAmount(row.Debit);
    prev.Credit += resolveVoucherAmount(row.Credit);
    openingMap.set(accountId, prev);
  }

  const periodMap = new Map(
    (periodAgg || []).map((row) => [
      String(row._id),
      {
        Debit: resolveVoucherAmount(row.Debit),
        Credit: resolveVoucherAmount(row.Credit),
      },
    ]),
  );

  const candidateIds = includeZeroAccounts
    ? accountIds
    : [
        ...new Set([
          ...openingMap.keys(),
          ...periodMap.keys(),
        ]),
      ].filter((id) => accountSet.has(id));

  const rows = [];
  for (const accountId of candidateIds) {
    const coa = coaById.get(accountId);
    if (!coa) continue;

    const openAmt = openingMap.get(accountId) || { Debit: 0, Credit: 0 };
    const periodAmt = periodMap.get(accountId) || { Debit: 0, Credit: 0 };

    const opening = money(openAmt.Debit - openAmt.Credit);
    const debit = money(periodAmt.Debit);
    const credit = money(periodAmt.Credit);
    const balance = money(opening + debit - credit);

    if (
      !includeZeroAccounts &&
      opening === 0 &&
      debit === 0 &&
      credit === 0
    ) {
      continue;
    }

    rows.push({
      accountId,
      accountCode: String(coa.AccountCode || ""),
      accountName: String(coa.AccountName || ""),
      stage: String(coa.Stage || ""),
      opening,
      debit,
      credit,
      balance,
    });
  }

  rows.sort(
    (a, b) => (parseFloat(a.accountCode) || 0) - (parseFloat(b.accountCode) || 0),
  );

  return {
    rows,
    totals: null,
    meta: {
      startDate,
      endDate,
      stage,
      fromAccountCode,
      toAccountCode,
      storeIds,
      printedBy: textOf(filters.printedBy),
    },
  };
};

const applySearchSortPage = (allRows, filters = {}) => {
  const search = textOf(filters.search);
  const sortBy = filters.sortBy || "accountCode";
  const sortDir = filters.sortDir || "asc";
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(
    500,
    Math.max(1, Number(filters.limit) || accountSummaryDefaultLimit),
  );

  let rows = allRows;
  if (search) {
    rows = rows.filter((row) => matchesSearch(row, search));
  }

  if (sortBy !== "accountCode" || sortDir !== "asc") {
    rows = [...rows].sort((a, b) => compareRows(a, b, sortBy, sortDir));
  }

  const totals = {
    opening: money(rows.reduce((sum, row) => sum + (Number(row.opening) || 0), 0)),
    debit: money(rows.reduce((sum, row) => sum + (Number(row.debit) || 0), 0)),
    credit: money(rows.reduce((sum, row) => sum + (Number(row.credit) || 0), 0)),
    balance: money(rows.reduce((sum, row) => sum + (Number(row.balance) || 0), 0)),
    accountCount: rows.length,
  };

  const total = rows.length;
  const start = (page - 1) * limit;
  const pageRows = rows.slice(start, start + limit);

  return { rows: pageRows, total, totals, page, limit };
};

export const accountSummaryLookupsService = async (query = {}, user) => {
  await repo.ensureIndexes();
  const stage = normalizeAccountSummaryStage(query.stage || "StageAll");
  const stageNumber = stageNumberOf(stage);

  const [years, rawAccounts] = await Promise.all([
    repo.findYears(),
    repo.findAccountsForSelect(stageNumber),
  ]);
  const accounts = filterReportChartAccounts(rawAccounts, user);

  return {
    stage,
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
    accounts: accounts.map((acc) => ({
      value: String(acc.AccountCode || ""),
      label: `${acc.AccountCode || ""} - ${acc.AccountName || ""}`.trim(),
      accountCode: String(acc.AccountCode || ""),
      accountName: String(acc.AccountName || ""),
      stage: String(acc.Stage || ""),
      accountId: String(acc._id),
    })),
  };
};

export const accountSummaryService = async (body = {}, user) => {
  const built = await buildAccountSummaryRows({ ...body, user });
  const paged = applySearchSortPage(built.rows, body);

  return {
    status: true,
    period: {
      startDate: built.meta.startDate,
      endDate: built.meta.endDate,
    },
    stage: built.meta.stage,
    fromAccountCode: built.meta.fromAccountCode,
    toAccountCode: built.meta.toAccountCode,
    rows: paged.rows,
    page: paged.page,
    limit: paged.limit,
    total: paged.total,
    totals: paged.totals,
    meta: {
      ...built.meta,
      startDate: built.meta.startDate,
      endDate: built.meta.endDate,
    },
  };
};

export const accountSummaryExportService = async (filters, res) => {
  const { createAccountSummaryWriter } = await import(
    "./accountSummary.export.js"
  );
  const format = filters.format || "xlsx";
  const writer = createAccountSummaryWriter(format, res);
  const built = await buildAccountSummaryRows(filters);
  const paged = applySearchSortPage(built.rows, {
    ...filters,
    page: 1,
    limit: Math.max(built.rows.length, 1),
  });

  const meta = {
    ...built.meta,
    period: `${built.meta.startDate} → ${built.meta.endDate}`,
  };
  await writer.writeMeta?.(meta);
  await writer.write(paged.rows);
  await writer.end({
    totals: paged.totals,
    total: paged.total,
    meta,
    totalsRow: {
      accountCode: "TOTAL",
      accountName: "",
      opening: paged.totals.opening,
      debit: paged.totals.debit,
      credit: paged.totals.credit,
      balance: paged.totals.balance,
    },
  });
};
