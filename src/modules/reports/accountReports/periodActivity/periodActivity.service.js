import {
  HEAD_OFFICE_STORE_ID,
  HEAD_OFFICE_STORE_NAME,
  normalizePeriodActivityStage,
  periodActivityDefaultLimit,
  periodActivityMonthLabels,
  stageNumberOf,
} from "../../../../constants/PeriodActivity.constants.js";
import { money } from "../../../../utils/number.js";
import { filterReportChartAccounts } from "../../../../utils/userAccess.js";
import { PeriodActivityRepository } from "./periodActivity.repository.js";

const repo = new PeriodActivityRepository();

const textOf = (value) => String(value ?? "").trim();

const emptyMonths = () => Array.from({ length: 12 }, () => 0);

const compareGroups = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  if (sortBy === "total") {
    return (Number(a.subtotal) - Number(b.subtotal)) * dir;
  }
  if (sortBy === "accountName") {
    return (
      String(a.accountName || "").localeCompare(String(b.accountName || ""), undefined, {
        sensitivity: "base",
      }) * dir
    );
  }
  return (
    ((parseFloat(a.accountCode) || 0) - (parseFloat(b.accountCode) || 0)) * dir
  );
};

const matchesSearch = (group, search) => {
  const q = textOf(search).toLowerCase();
  if (!q) return true;
  if (
    String(group.accountCode || "")
      .toLowerCase()
      .includes(q) ||
    String(group.accountName || "")
      .toLowerCase()
      .includes(q)
  ) {
    return true;
  }
  return (group.stores || []).some((store) =>
    String(store.storeName || "")
      .toLowerCase()
      .includes(q),
  );
};

/**
 * Period Activity — store-wise fiscal-month nets (Debit − Credit).
 * Period vouchers only; ignore opening / VoucherBefore.
 */
export const buildPeriodActivityGroups = async (filters = {}) => {
  await repo.ensureIndexes();

  const startDate = textOf(filters.startDate);
  const endDate = textOf(filters.endDate);
  const yearLabel =
    textOf(filters.yearLabel) || `${startDate} to ${endDate}`;
  const stage = normalizePeriodActivityStage(filters.stage);
  const stageNumber = stageNumberOf(stage);
  const fromAccountCode = textOf(filters.fromAccountCode);
  const toAccountCode = textOf(filters.toAccountCode);
  const storeIds = Array.isArray(filters.storeIds)
    ? filters.storeIds.map(String).filter(Boolean)
    : [];

  const meta = {
    startDate,
    endDate,
    yearLabel,
    stage,
    fromAccountCode,
    toAccountCode,
    storeIds,
    printedBy: textOf(filters.printedBy),
  };

  const accounts = filterReportChartAccounts(
    await repo.findAccounts({
      stageNumber,
      fromAccountCode,
      toAccountCode,
    }),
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
      storeIds,
    }),
    repo.findStores(),
  ]);

  const storeNameById = new Map(
    (stores || []).map((store) => [
      String(store._id),
      textOf(store.StoreName) || String(store._id),
    ]),
  );

  /** accountId → storeId → months[12] nets */
  const bucket = new Map();

  for (const row of aggRows || []) {
    const accountId = String(row?._id?.Account || "").trim();
    if (!accountId || !accountSet.has(accountId)) continue;

    let storeId = String(row?._id?.store || HEAD_OFFICE_STORE_ID).trim();
    if (
      !storeId ||
      storeId === "0" ||
      storeId === "null" ||
      storeId === "undefined"
    ) {
      storeId = HEAD_OFFICE_STORE_ID;
    }

    const fiscalMonth = Number(row?._id?.fiscalMonth);
    if (!Number.isInteger(fiscalMonth) || fiscalMonth < 0 || fiscalMonth > 11) {
      continue;
    }

    const net = money((Number(row.Debit) || 0) - (Number(row.Credit) || 0));
    if (!bucket.has(accountId)) bucket.set(accountId, new Map());
    const storeMap = bucket.get(accountId);
    if (!storeMap.has(storeId)) storeMap.set(storeId, emptyMonths());
    storeMap.get(storeId)[fiscalMonth] = money(
      storeMap.get(storeId)[fiscalMonth] + net,
    );
  }

  const groups = [];
  for (const [accountId, storeMap] of bucket.entries()) {
    const coa = coaById.get(accountId);
    if (!coa) continue;

    const storeRows = [];
    for (const [storeId, months] of storeMap.entries()) {
      const storeName =
        storeId === HEAD_OFFICE_STORE_ID
          ? HEAD_OFFICE_STORE_NAME
          : storeNameById.get(storeId) || HEAD_OFFICE_STORE_NAME;
      const total = money(months.reduce((sum, value) => sum + value, 0));
      storeRows.push({
        storeId,
        storeName,
        months: months.map((value) => money(value)),
        total,
      });
    }

    storeRows.sort((a, b) =>
      String(a.storeName).localeCompare(String(b.storeName), undefined, {
        sensitivity: "base",
      }),
    );

    if (!storeRows.length) continue;

    const subtotalMonths = emptyMonths();
    for (const store of storeRows) {
      store.months.forEach((value, index) => {
        subtotalMonths[index] = money(subtotalMonths[index] + value);
      });
    }
    const subtotal = money(subtotalMonths.reduce((sum, value) => sum + value, 0));

    groups.push({
      accountId,
      accountCode: String(coa.AccountCode || ""),
      accountName: String(coa.AccountName || ""),
      stage: String(coa.Stage || ""),
      stores: storeRows,
      subtotalMonths,
      subtotal,
    });
  }

  groups.sort(
    (a, b) => (parseFloat(a.accountCode) || 0) - (parseFloat(b.accountCode) || 0),
  );

  return { groups, meta };
};

const applySearchSortPage = (allGroups, filters = {}) => {
  const search = textOf(filters.search);
  const sortBy = filters.sortBy || "accountCode";
  const sortDir = filters.sortDir || "asc";
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(
    200,
    Math.max(1, Number(filters.limit) || periodActivityDefaultLimit),
  );

  let groups = allGroups;
  if (search) {
    groups = groups.filter((group) => matchesSearch(group, search));
  }

  if (sortBy !== "accountCode" || sortDir !== "asc") {
    groups = [...groups].sort((a, b) => compareGroups(a, b, sortBy, sortDir));
  }

  const grandMonths = emptyMonths();
  let storeRowCount = 0;
  for (const group of groups) {
    storeRowCount += group.stores.length;
    group.subtotalMonths.forEach((value, index) => {
      grandMonths[index] = money(grandMonths[index] + value);
    });
  }
  const grandTotal = money(grandMonths.reduce((sum, value) => sum + value, 0));

  const totals = {
    months: grandMonths,
    total: grandTotal,
    accountCount: groups.length,
    storeRowCount,
  };

  const totalGroups = groups.length;
  const start = (page - 1) * limit;
  const pageGroups = groups.slice(start, start + limit);

  return { groups: pageGroups, totalGroups, totals, page, limit };
};

export const periodActivityLookupsService = async (query = {}, user) => {
  await repo.ensureIndexes();
  const stage = normalizePeriodActivityStage(query.stage || "StageAll");
  const stageNumber = stageNumberOf(stage);

  const [years, rawAccounts] = await Promise.all([
    repo.findYears(),
    repo.findAccountsForSelect(stageNumber),
  ]);
  const accounts = filterReportChartAccounts(rawAccounts, user);

  return {
    stage,
    monthLabels: periodActivityMonthLabels,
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

export const periodActivityService = async (body = {}, user) => {
  const built = await buildPeriodActivityGroups({ ...body, user });
  const paged = applySearchSortPage(built.groups, body);

  return {
    status: true,
    period: {
      startDate: built.meta.startDate,
      endDate: built.meta.endDate,
      yearLabel: built.meta.yearLabel,
    },
    monthLabels: periodActivityMonthLabels,
    stage: built.meta.stage,
    fromAccountCode: built.meta.fromAccountCode,
    toAccountCode: built.meta.toAccountCode,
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

export const periodActivityExportService = async (filters, res) => {
  const { createPeriodActivityWriter } = await import(
    "./periodActivity.export.js"
  );
  const format = filters.format || "xlsx";
  const built = await buildPeriodActivityGroups(filters);
  const paged = applySearchSortPage(built.groups, {
    ...filters,
    page: 1,
    limit: Math.max(built.groups.length, 1),
  });

  const meta = {
    ...built.meta,
    period: `${built.meta.startDate} → ${built.meta.endDate}`,
    yearLabel: built.meta.yearLabel,
    monthLabels: periodActivityMonthLabels,
  };

  if (format === "json") {
    res.status(200);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(
      JSON.stringify({
        groups: paged.groups,
        monthLabels: periodActivityMonthLabels,
        totals: paged.totals,
        total: paged.totalGroups,
        totalGroups: paged.totalGroups,
        meta,
      }),
    );
    return;
  }

  const writer = createPeriodActivityWriter(format, res);

  const flatRows = [];
  for (const group of paged.groups) {
    group.stores.forEach((store, index) => {
      flatRows.push({
        accountCode: index === 0 ? group.accountCode : "",
        accountName: index === 0 ? group.accountName : "",
        storeName: store.storeName,
        months: store.months,
        total: store.total,
        rowType: "store",
      });
    });
    flatRows.push({
      accountCode: "",
      accountName: "",
      storeName: `${group.accountName} - Total`,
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
      accountCode: "",
      accountName: "",
      storeName: "GRAND TOTAL",
      months: paged.totals.months,
      total: paged.totals.total,
      rowType: "grand",
    },
  });
};
