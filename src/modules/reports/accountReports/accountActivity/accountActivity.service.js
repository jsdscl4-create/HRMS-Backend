import {
  accountActivityDefaultLimit,
  normalizeAccountActivityStage,
  stageNumberOf,
} from "../../../../constants/AccountActivity.constants.js";
import { money } from "../../../../utils/number.js";
import { filterReportChartAccounts } from "../../../../utils/userAccess.js";
import { AccountSummaryRepository } from "../accountSummary/accountSummary.repository.js";

const repo = new AccountSummaryRepository();

const textOf = (value) => String(value ?? "").trim();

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
 * Account Activity — period Debit/Credit only (ignore VoucherBefore / opening).
 * Reuses Account Summary COA filter + period sumByAccount helper.
 */
export const buildAccountActivityRows = async (filters = {}) => {
  await repo.ensureIndexes();

  const startDate = textOf(filters.startDate);
  const endDate = textOf(filters.endDate);
  const stage = normalizeAccountActivityStage(filters.stage);
  const stageNumber = stageNumberOf(stage);
  const fromAccountCode = textOf(filters.fromAccountCode);
  const toAccountCode = textOf(filters.toAccountCode);
  const storeIds = Array.isArray(filters.storeIds)
    ? filters.storeIds.map(String).filter(Boolean)
    : [];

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
  const coaById = new Map(accounts.map((acc) => [String(acc._id), acc]));

  const periodAgg = await repo.sumByAccount({
    from: startDate,
    to: endDate,
    accountIds,
    storeIds,
  });

  const rows = [];
  for (const row of periodAgg || []) {
    const accountId = String(row._id || "").trim();
    if (!accountId || !accountSet.has(accountId)) continue;

    const coa = coaById.get(accountId);
    if (!coa) continue;

    const debit = money(row.Debit);
    const credit = money(row.Credit);
    if (debit === 0 && credit === 0) continue;

    rows.push({
      accountId,
      accountCode: String(coa.AccountCode || ""),
      accountName: String(coa.AccountName || ""),
      stage: String(coa.Stage || ""),
      debit,
      credit,
      balance: money(debit - credit),
    });
  }

  rows.sort(
    (a, b) => (parseFloat(a.accountCode) || 0) - (parseFloat(b.accountCode) || 0),
  );

  return {
    rows,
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
    Math.max(1, Number(filters.limit) || accountActivityDefaultLimit),
  );

  let rows = allRows;
  if (search) {
    rows = rows.filter((row) => matchesSearch(row, search));
  }

  if (sortBy !== "accountCode" || sortDir !== "asc") {
    rows = [...rows].sort((a, b) => compareRows(a, b, sortBy, sortDir));
  }

  const totals = {
    debit: money(rows.reduce((sum, row) => sum + (Number(row.debit) || 0), 0)),
    credit: money(rows.reduce((sum, row) => sum + (Number(row.credit) || 0), 0)),
    balance: money(
      rows.reduce((sum, row) => sum + (Number(row.balance) || 0), 0),
    ),
    accountCount: rows.length,
  };

  const total = rows.length;
  const start = (page - 1) * limit;
  const pageRows = rows.slice(start, start + limit);

  return { rows: pageRows, total, totals, page, limit };
};

export const accountActivityLookupsService = async (query = {}, user) => {
  await repo.ensureIndexes();
  const stage = normalizeAccountActivityStage(query.stage || "StageAll");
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

export const accountActivityService = async (body = {}, user) => {
  const built = await buildAccountActivityRows({ ...body, user });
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

export const accountActivityExportService = async (filters, res) => {
  const { createAccountActivityWriter } = await import(
    "./accountActivity.export.js"
  );
  const format = filters.format || "xlsx";
  const writer = createAccountActivityWriter(format, res);
  const built = await buildAccountActivityRows(filters);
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
      debit: paged.totals.debit,
      credit: paged.totals.credit,
      balance: paged.totals.balance,
    },
  });
};
