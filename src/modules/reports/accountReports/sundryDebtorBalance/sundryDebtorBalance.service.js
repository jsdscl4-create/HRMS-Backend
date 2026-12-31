import {
  sundryDebtorBalanceDefaultLimit,
  sundryDebtorBalanceExportBatch,
} from "../../../../constants/SundryDebtorBalance.constants.js";
import { labels } from "../../../../labels/index.js";
import { round2 } from "../../../../utils/number.js";
import { reportScopeBlocksAll } from "../../../../utils/reportScope.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { createSundryDebtorBalanceWriter } from "./sundryDebtorBalance.export.js";
import {
  SundryDebtorBalanceRepository,
  stripInternalIds,
} from "./sundryDebtorBalance.repository.js";

const repo = new SundryDebtorBalanceRepository();

const text = (value) => String(value ?? "").trim();

const emptyTotals = () => ({
  totalOpening: 0,
  totalDebit: 0,
  totalCredit: 0,
  netBalance: 0,
  totalVouchers: 0,
  count: 0,
});

const idSet = (ids = []) => new Set(ids.map((id) => text(id)).filter(Boolean));

const matchesIdFilter = (selected, value) => {
  if (!selected.size) return true;
  if (!value) return false;
  return selected.has(value);
};

const matchesSearch = (row, search) => {
  const needle = text(search).toLowerCase();
  if (!needle) return true;
  return [
    row.accountName,
    row.oldCode,
    row.code,
    row.distributorCode,
    row.Zone,
    row.Region,
    row.ZSM,
    row.OrderBooker,
    row.Group,
    row.City,
    row.accountCode,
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
  return String(a.accountName ?? "").localeCompare(String(b.accountName ?? ""));
};

const sumTotals = (rows) => {
  const totals = emptyTotals();
  for (const row of rows) {
    totals.totalOpening += row.opening || 0;
    totals.totalDebit += row.totalDebit || 0;
    totals.totalCredit += row.totalCredit || 0;
    totals.netBalance += row.netBalance || 0;
    totals.totalVouchers += row.voucherCount || 0;
  }
  totals.count = rows.length;
  return {
    totalOpening: round2(totals.totalOpening),
    totalDebit: round2(totals.totalDebit),
    totalCredit: round2(totals.totalCredit),
    netBalance: round2(totals.netBalance),
    totalVouchers: totals.totalVouchers,
    count: totals.count,
  };
};

const roundRow = (row) => ({
  ...row,
  opening: round2(row.opening),
  totalDebit: round2(row.totalDebit),
  totalCredit: round2(row.totalCredit),
  netBalance: round2(row.netBalance),
});

export const buildSundryDebtorBalanceRows = async (filters = {}) => {
  if (reportScopeBlocksAll(filters)) {
    return { rows: [], openingYear: null, warning: "" };
  }
  await repo.ensureIndexes();

  const distributors = await repo.loadDistributorDocs(filters.distributorIds);
  const distributorById = new Map(
    distributors.map((doc) => [String(doc._id), doc]),
  );
  const clientValues = oidList([...distributorById.keys()]);

  const opening = await repo.findOpeningYear(filters.startDate);
  const { period, before, openingRows } = await repo.aggregateVoucherLines({
    startDate: filters.startDate,
    endDate: filters.endDate,
    clientValues,
    opening,
  });

  const groups = repo.groupBalances([
    ...period,
    ...before,
    ...openingRows,
  ]);

  const lookups = await repo.loadLookups(distributors);

  const regionIds = idSet(filters.regionIds);
  const cityIds = idSet(filters.cityIds);
  const zoneIds = idSet(filters.zoneIds);
  const orderBookerIds = idSet(filters.orderBookerIds);
  const groupIds = idSet(filters.groupIds);

  const rows = [];
  for (const [clientId, balance] of groups) {
    const distributor = distributorById.get(clientId);
    if (!distributor) continue;
    const enriched = repo.enrichRow(balance, distributor, lookups);
    if (!matchesIdFilter(cityIds, enriched._cityId)) continue;
    if (!matchesIdFilter(groupIds, enriched._groupId)) continue;
    if (!matchesIdFilter(orderBookerIds, enriched._orderBookerId)) continue;
    if (!matchesIdFilter(zoneIds, enriched._zoneId)) continue;
    if (!matchesIdFilter(regionIds, enriched._regionId)) continue;
    if (!matchesSearch(enriched, filters.search)) continue;
    rows.push(roundRow(stripInternalIds(enriched)));
  }

  rows.sort((a, b) => compare(a, b, filters.sortBy, filters.sortDir));
  return {
    rows,
    openingYear: opening
      ? { DateStart: opening.DateStart, DateEnd: opening.DateEnd }
      : null,
    warning: opening
      ? null
      : "No opening year found for startDate; Opening treated as 0 (period vouchers only).",
  };
};

export const sundryDebtorBalanceService = async (filters = {}) => {
  const page = filters.page || 1;
  const limit = filters.limit || sundryDebtorBalanceDefaultLimit;
  const built = await buildSundryDebtorBalanceRows(filters);
  const totals = sumTotals(built.rows);
  const start = (page - 1) * limit;
  const pageRows = built.rows.slice(start, start + limit);

  return {
    status: true,
    hasData: built.rows.length > 0,
    message: built.rows.length
      ? labels.sundryDebtorBalanceFetchedSuccessfully
      : "No sundry debtor balances found for the selected filters.",
    meta: {
      companyName: labels.companyName || "Pearl Dynamics",
      reportTitle: labels.sundryDebtorBalance || "Sundry Debtor Balance",
      generatedAt: new Date().toISOString(),
      startDate: filters.startDate,
      endDate: filters.endDate,
      warning: built.warning,
    },
    data: pageRows,
    rows: pageRows,
    page,
    limit,
    total: built.rows.length,
    totals,
    openingYear: built.openingYear,
  };
};

export const sundryDebtorBalanceExportService = async (filters, res) => {
  const built = await buildSundryDebtorBalanceRows(filters);
  const totals = sumTotals(built.rows);
  const writer = createSundryDebtorBalanceWriter(filters.format || "xlsx", res);

  for (let i = 0; i < built.rows.length; i += sundryDebtorBalanceExportBatch) {
    await writer.write(built.rows.slice(i, i + sundryDebtorBalanceExportBatch));
  }

  await writer.end({
    total: built.rows.length,
    totals,
    totalsRow: {
      accountName: "TOTAL",
      opening: totals.totalOpening,
      totalDebit: totals.totalDebit,
      totalCredit: totals.totalCredit,
      netBalance: totals.netBalance,
    },
  });
};
