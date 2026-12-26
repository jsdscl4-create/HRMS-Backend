import { periodExpenseRevenueMonthLabels } from "../../../../constants/PeriodExpenseRevenue.constants.js";
import {
  buildPeriodExpenseRevenueReport,
  prepareAccounts,
} from "./periodExpenseRevenue.builder.js";
import { PeriodExpenseRevenueRepository } from "./periodExpenseRevenue.repository.js";
import { rowMatchesReportStores } from "../../../../utils/reportScope.js";
import { filterReportChartAccounts } from "../../../../utils/userAccess.js";

const repo = new PeriodExpenseRevenueRepository();

const textOf = (value) => String(value ?? "").trim();

const filterReportBySearch = (report, search) => {
  const q = textOf(search).toLowerCase();
  if (!q) return report;

  const matchText = (...parts) =>
    parts.some((p) => String(p || "").toLowerCase().includes(q));

  const revenueGroups = (report.revenueGroups || [])
    .map((group) => {
      const accounts = (group.accounts || []).filter(
        (acc) =>
          matchText(group.code, group.name, acc.code, acc.accountName) ||
          (acc.departments || []).some((d) => matchText(d.storeName)),
      );
      if (
        !accounts.length &&
        !matchText(group.code, group.name)
      ) {
        return null;
      }
      return {
        ...group,
        accounts: accounts.length ? accounts : group.accounts,
      };
    })
    .filter(Boolean);

  const expenseDeptGroups = (report.expenseDeptGroups || [])
    .map((group) => {
      const accounts = (group.accounts || []).filter(
        (acc) =>
          matchText(group.code, group.name, acc.code, acc.accountName) ||
          (acc.departments || []).some((d) => matchText(d.storeName)),
      );
      if (!accounts.length && !matchText(group.code, group.name)) return null;
      return {
        ...group,
        accounts: accounts.length ? accounts : group.accounts,
      };
    })
    .filter(Boolean);

  const storeGroups = (report.storeGroups || [])
    .map((group) => {
      if (matchText(group.storeName)) return group;
      const accounts = (group.accounts || []).filter((acc) =>
        matchText(acc.code, acc.accountName),
      );
      if (!accounts.length) return null;
      return { ...group, accounts };
    })
    .filter(Boolean);

  return {
    ...report,
    revenueGroups,
    expenseDeptGroups,
    storeGroups,
  };
};

export const buildPeriodExpenseRevenuePayload = async (filters = {}) => {
  await repo.ensureIndexes();
  const startDate = textOf(filters.startDate);
  const endDate = textOf(filters.endDate);
  const yearLabel =
    textOf(filters.yearLabel) || `${startDate} to ${endDate}`;

  const [loadedAccounts, stores] = await Promise.all([
    repo.findAccounts(),
    repo.findStores(),
  ]);
  const allAccounts = filterReportChartAccounts(loadedAccounts, filters.user, {
    keepParents: true,
  });

  const { accountIds } = prepareAccounts(allAccounts);
  const ledgerRows = (
    await repo.aggregateLedger(startDate, endDate, accountIds)
  ).filter((row) => rowMatchesReportStores(row?._id?.store, filters));

  const shaped = buildPeriodExpenseRevenueReport({
    allAccounts,
    stores,
    ledgerRows,
  });

  const filtered = filterReportBySearch(shaped, filters.search);

  return {
    status: true,
    period: { startDate, endDate, yearLabel },
    monthLabels: periodExpenseRevenueMonthLabels,
    revenueGroups: filtered.revenueGroups,
    expenseDeptGroups: filtered.expenseDeptGroups,
    storeGroups: filtered.storeGroups,
    // Totals always from FULL year set (search only filters displayed groups).
    totals: shaped.totals,
    meta: {
      startDate,
      endDate,
      yearLabel,
      printedBy: textOf(filters.printedBy),
    },
  };
};

export const periodExpenseRevenueLookupsService = async () => {
  await repo.ensureIndexes();
  const years = await repo.findYears();
  return {
    monthLabels: periodExpenseRevenueMonthLabels,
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

export const periodExpenseRevenueService = async (body = {}, user) =>
  buildPeriodExpenseRevenuePayload({ ...body, user });

export const periodExpenseRevenueExportService = async (filters, res) => {
  const { createPeriodExpenseRevenueWriter } = await import(
    "./periodExpenseRevenue.export.js"
  );
  const format = filters.format || "xlsx";
  const payload = await buildPeriodExpenseRevenuePayload(filters);

  if (format === "json") {
    res.status(200);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(payload));
    return;
  }

  const writer = createPeriodExpenseRevenueWriter(format, res);
  await writer.writeMeta?.(payload.meta);
  await writer.write(payload);
  await writer.end({ totals: payload.totals, meta: payload.meta });
};
