import {
  HEAD_OFFICE_STORE_NAME,
  periodExpenseAccountPrefix,
  periodExpenseDefaultLimit,
  periodExpenseFilterNote,
  periodExpenseMonthLabels,
} from "../../../../constants/PeriodExpense.constants.js";
import { money } from "../../../../utils/number.js";
import { rowMatchesReportStores } from "../../../../utils/reportScope.js";
import { filterReportChartAccounts } from "../../../../utils/userAccess.js";
import { PeriodExpenseRepository } from "./periodExpense.repository.js";

const repo = new PeriodExpenseRepository();

const textOf = (value) => String(value ?? "").trim();

const emptyMonths = () => Array.from({ length: 12 }, () => 0);

/**
 * Legacy Period Expense Head Office merge — group by normalized NAME.
 */
export const normalizeStoreName = (rawStoreId, storeLookup) => {
  if (
    rawStoreId == null ||
    rawStoreId === "" ||
    rawStoreId === "none" ||
    rawStoreId === "0" ||
    rawStoreId === 0
  ) {
    return HEAD_OFFICE_STORE_NAME;
  }
  const name = textOf(storeLookup.get(String(rawStoreId)) || "");
  if (!name || /^head\s*office$/i.test(name)) return HEAD_OFFICE_STORE_NAME;
  return name;
};

const matchesSearch = (group, search) => {
  const q = textOf(search).toLowerCase();
  if (!q) return true;
  if (String(group.storeName || "").toLowerCase().includes(q)) return true;
  return (group.accounts || []).some(
    (acc) =>
      String(acc.accountCode || "")
        .toLowerCase()
        .includes(q) ||
      String(acc.accountName || "")
        .toLowerCase()
        .includes(q),
  );
};

const compareGroups = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  if (sortBy === "total") {
    return (Number(a.subtotal) - Number(b.subtotal)) * dir;
  }
  return (
    String(a.storeName || "").localeCompare(String(b.storeName || ""), undefined, {
      sensitivity: "base",
    }) * dir
  );
};

export const buildPeriodExpenseGroups = async (filters = {}) => {
  await repo.ensureIndexes();

  const startDate = textOf(filters.startDate);
  const endDate = textOf(filters.endDate);
  const yearLabel =
    textOf(filters.yearLabel) || `${startDate} to ${endDate}`;
  const prefix = textOf(filters.accountPrefix) || periodExpenseAccountPrefix;

  const meta = {
    startDate,
    endDate,
    yearLabel,
    filterNote: periodExpenseFilterNote,
    printedBy: textOf(filters.printedBy),
  };

  const accounts = filterReportChartAccounts(
    await repo.findExpenseAccounts(prefix),
    filters.user,
  );
  if (!accounts.length) {
    return { groups: [], meta };
  }

  const accountIds = accounts.map((acc) => String(acc._id));
  const accountSet = new Set(accountIds);
  const coaById = new Map(accounts.map((acc) => [String(acc._id), acc]));

  const [aggRows, stores] = await Promise.all([
    repo.sumByAccountStoreMonth({
      from: startDate,
      to: endDate,
      accountIds,
    }),
    repo.findStores(),
  ]);

  const storeLookup = new Map(
    (stores || []).map((store) => [
      String(store._id),
      textOf(store.StoreName),
    ]),
  );

  /** storeName → accountId → months[12] */
  const bucket = new Map();

  for (const row of aggRows || []) {
    const accountId = String(row?._id?.Account || "").trim();
    if (!accountId || !accountSet.has(accountId)) continue;
    if (!rowMatchesReportStores(row?._id?.store, filters)) continue;

    const storeName = normalizeStoreName(row?._id?.store, storeLookup);
    const fiscalMonth = Number(row?._id?.fiscalMonth);
    if (!Number.isInteger(fiscalMonth) || fiscalMonth < 0 || fiscalMonth > 11) {
      continue;
    }

    const net = money((Number(row.Debit) || 0) - (Number(row.Credit) || 0));
    if (!bucket.has(storeName)) bucket.set(storeName, new Map());
    const accountMap = bucket.get(storeName);
    if (!accountMap.has(accountId)) accountMap.set(accountId, emptyMonths());
    accountMap.get(accountId)[fiscalMonth] = money(
      accountMap.get(accountId)[fiscalMonth] + net,
    );
  }

  const groups = [];
  for (const [storeName, accountMap] of bucket.entries()) {
    const accountRows = [];
    for (const [accountId, months] of accountMap.entries()) {
      const coa = coaById.get(accountId);
      if (!coa) continue;
      const total = money(months.reduce((sum, value) => sum + value, 0));
      accountRows.push({
        accountId,
        accountCode: String(coa.AccountCode || ""),
        accountName: String(coa.AccountName || ""),
        months: months.map((value) => money(value)),
        total,
      });
    }

    accountRows.sort(
      (a, b) =>
        (parseFloat(a.accountCode) || 0) - (parseFloat(b.accountCode) || 0),
    );

    if (!accountRows.length) continue;

    const subtotalMonths = emptyMonths();
    for (const acc of accountRows) {
      acc.months.forEach((value, index) => {
        subtotalMonths[index] = money(subtotalMonths[index] + value);
      });
    }
    const subtotal = money(
      subtotalMonths.reduce((sum, value) => sum + value, 0),
    );

    groups.push({
      storeName,
      accounts: accountRows,
      subtotalMonths,
      subtotal,
    });
  }

  groups.sort((a, b) =>
    String(a.storeName).localeCompare(String(b.storeName), undefined, {
      sensitivity: "base",
    }),
  );

  return { groups, meta };
};

const applySearchSortPage = (allGroups, filters = {}) => {
  const search = textOf(filters.search);
  const sortBy = filters.sortBy || "storeName";
  const sortDir = filters.sortDir || "asc";
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number(filters.limit) || periodExpenseDefaultLimit),
  );

  let groups = allGroups;
  if (search) {
    groups = groups.filter((group) => matchesSearch(group, search));
  }

  if (sortBy !== "storeName" || sortDir !== "asc") {
    groups = [...groups].sort((a, b) => compareGroups(a, b, sortBy, sortDir));
  }

  const grandMonths = emptyMonths();
  let accountRowCount = 0;
  for (const group of groups) {
    accountRowCount += group.accounts.length;
    group.subtotalMonths.forEach((value, index) => {
      grandMonths[index] = money(grandMonths[index] + value);
    });
  }
  const grandTotal = money(grandMonths.reduce((sum, value) => sum + value, 0));

  const totals = {
    months: grandMonths,
    total: grandTotal,
    storeCount: groups.length,
    accountRowCount,
  };

  const totalGroups = groups.length;
  const start = (page - 1) * limit;
  const pageGroups = groups.slice(start, start + limit);

  return { groups: pageGroups, totalGroups, totals, page, limit };
};

export const periodExpenseLookupsService = async () => {
  await repo.ensureIndexes();
  const years = await repo.findYears();
  return {
    filterNote: periodExpenseFilterNote,
    monthLabels: periodExpenseMonthLabels,
    years: years
      .map((year) => {
        const dateFrom = textOf(year.DateStart).slice(0, 10);
        const dateTo = textOf(year.DateEnd).slice(0, 10);
        if (!dateFrom || !dateTo) return null;
        return {
          value: dateFrom.slice(0, 4),
          label: `${dateFrom} to ${dateTo}`,
          dateFrom,
          dateTo,
          startDate: dateFrom,
          endDate: dateTo,
        };
      })
      .filter(Boolean),
  };
};

export const periodExpenseService = async (body = {}, user) => {
  const built = await buildPeriodExpenseGroups({ ...body, user });
  const paged = applySearchSortPage(built.groups, body);

  return {
    status: true,
    period: {
      startDate: built.meta.startDate,
      endDate: built.meta.endDate,
      yearLabel: built.meta.yearLabel,
    },
    monthLabels: periodExpenseMonthLabels,
    filterNote: periodExpenseFilterNote,
    groups: paged.groups,
    page: paged.page,
    limit: paged.limit,
    totalGroups: paged.totalGroups,
    total: paged.totalGroups,
    totals: paged.totals,
    meta: {
      ...built.meta,
      startDate: built.meta.startDate,
      endDate: built.meta.endDate,
      yearLabel: built.meta.yearLabel,
    },
  };
};

export const periodExpenseExportService = async (filters, res) => {
  const { createPeriodExpenseWriter } = await import(
    "./periodExpense.export.js"
  );
  const format = filters.format || "xlsx";
  const built = await buildPeriodExpenseGroups(filters);
  const paged = applySearchSortPage(built.groups, {
    ...filters,
    page: 1,
    limit: Math.max(built.groups.length, 1),
  });

  const meta = {
    ...built.meta,
    period: `${built.meta.startDate} → ${built.meta.endDate}`,
    yearLabel: built.meta.yearLabel,
    monthLabels: periodExpenseMonthLabels,
    filterNote: periodExpenseFilterNote,
  };

  if (format === "json") {
    res.status(200);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(
      JSON.stringify({
        groups: paged.groups,
        monthLabels: periodExpenseMonthLabels,
        filterNote: periodExpenseFilterNote,
        totals: paged.totals,
        total: paged.totalGroups,
        totalGroups: paged.totalGroups,
        meta,
      }),
    );
    return;
  }

  const writer = createPeriodExpenseWriter(format, res);
  const flatRows = [];
  for (const group of paged.groups) {
    flatRows.push({
      accountCode: group.storeName,
      accountName: "",
      months: emptyMonths(),
      total: "",
      rowType: "heading",
    });
    for (const acc of group.accounts) {
      flatRows.push({
        accountCode: acc.accountCode,
        accountName: acc.accountName,
        months: acc.months,
        total: acc.total,
        rowType: "account",
      });
    }
    flatRows.push({
      accountCode: `${group.storeName} - Total`,
      accountName: "",
      months: group.subtotalMonths,
      total: group.subtotal,
      rowType: "subtotal",
    });
  }

  await writer.writeMeta?.(meta);
  await writer.write(flatRows);
  await writer.end({
    totals: paged.totals,
    total: paged.totalGroups,
    meta,
    totalsRow: {
      accountCode: "GRAND TOTAL",
      accountName: "",
      months: paged.totals.months,
      total: paged.totals.total,
      rowType: "grand",
    },
  });
};
