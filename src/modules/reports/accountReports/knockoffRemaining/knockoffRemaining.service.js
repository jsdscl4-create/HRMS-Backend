import {
  knockoffRemainingDefaultLimit,
  knockoffRemainingDefaultMinOpen,
  knockoffRemainingExportBatch,
} from "../../../../constants/KnockoffRemaining.constants.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { createKnockoffRemainingWriter } from "./knockoffRemaining.export.js";
import {
  KnockoffRemainingRepository,
  textOf,
} from "./knockoffRemaining.repository.js";

const repo = new KnockoffRemainingRepository();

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

const matchesSearch = (row, search) => {
  const needle = textOf(search).toLowerCase();
  if (!needle) return true;
  return [
    row.voucherNumber,
    row.clientName,
    row.clientCode,
    row.clientRef2,
    row.narration,
    row.storeName,
    row.voucherType,
  ].some((value) => textOf(value).toLowerCase().includes(needle));
};

const compare = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  if (sortBy === "voucherDate") {
    const result = String(a.voucherDateRaw ?? "").localeCompare(
      String(b.voucherDateRaw ?? ""),
    );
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
  return String(a.voucherNumber ?? "").localeCompare(
    String(b.voucherNumber ?? ""),
  );
};

const sumTotals = (rows) => {
  let totalCredit = 0;
  for (const row of rows) {
    totalCredit = money(totalCredit + (Number(row.openCredit) || 0));
  }
  return {
    totalCredit,
    totalTransactions: rows.length,
  };
};

export const knockoffRemainingLookupsService = async () => {
  const [distributors, stores] = await Promise.all([
    repo.findDistributors(),
    repo.findStores(),
  ]);
  return {
    distributors: distributors.map((doc) => ({
      value: String(doc._id),
      label: textOf(doc.DistrbutorName) || String(doc._id),
      code: textOf(doc.code || doc.DistrbutorSystemCode),
    })),
    stores: stores.map((store) => ({
      value: String(store._id),
      label: textOf(store.StoreName) || String(store._id),
    })),
  };
};

export const buildKnockoffRemainingRows = async (filters = {}) => {
  await repo.ensureIndexes();
  const { lines, distributorById } = await repo.findPoolLines({
    clientId: filters.clientId || null,
    startDate: filters.startDate || null,
    endDate: filters.endDate || null,
  });

  const storeIds = [
    ...new Set(lines.map((line) => textOf(line.storeId)).filter(Boolean)),
  ];
  const stores = await repo.findStoresByIds(storeIds);
  const storeById = new Map(
    stores.map((store) => [String(store._id), textOf(store.StoreName)]),
  );

  const minOpen = Number(filters.minOpenCredit ?? knockoffRemainingDefaultMinOpen);
  const filterStore = textOf(filters.storeId);
  const scopedStores = Array.isArray(filters.storeIds)
    ? filters.storeIds.map(textOf).filter(Boolean)
    : [];

  let rows = [];
  for (const line of lines) {
    const distributor = distributorById.get(line.clientId);
    const clientName = textOf(distributor?.name);
    // Legacy drops unknown clients (empty name). Keep that parity.
    if (!clientName) continue;
    if (line.openCredit < minOpen) continue;
    if (scopedStores.length && !scopedStores.includes(textOf(line.storeId))) continue;
    if (!scopedStores.length && filterStore && textOf(line.storeId) !== filterStore) continue;

    const storeName =
      storeById.get(textOf(line.storeId)) || textOf(line.storeId) || "";

    const row = {
      voucherNumber: line.voucherNumber,
      voucherDateRaw: line.voucherDate,
      voucherDate: formatLedgerDate(line.voucherDate),
      voucherType: line.voucherType,
      clientId: line.clientId,
      clientCode: textOf(distributor?.code),
      clientName,
      openCredit: money(line.openCredit),
      creditOriginal: money(line.creditOriginal),
      remainOriginal: money(line.remainOriginal),
      clientRef2: line.clientRef2,
      narration: line.narration,
      store: line.storeId,
      storeName,
      debit: money(line.debit),
    };

    if (!matchesSearch(row, filters.search)) continue;
    rows.push(row);
  }

  rows.sort((a, b) =>
    compare(a, b, filters.sortBy || "voucherDate", filters.sortDir || "asc"),
  );

  return rows.map((row, index) => ({
    ...row,
    id: index + 1,
  }));
};

const publicRow = (row) => {
  const { voucherDateRaw, ...rest } = row;
  return rest;
};

export const knockoffRemainingService = async (filters = {}) => {
  const page = filters.page || 1;
  const limit = filters.limit || knockoffRemainingDefaultLimit;
  const rows = await buildKnockoffRemainingRows(filters);
  const totals = sumTotals(rows);
  const start = (page - 1) * limit;
  const pageRows = rows.slice(start, start + limit).map(publicRow);

  return {
    status: true,
    hasData: rows.length > 0,
    message: rows.length
      ? labels.knockoffRemainingFetchedSuccessfully
      : "No knockoff remaining rows found for the selected filters.",
    period: {
      startDate: filters.startDate || null,
      endDate: filters.endDate || null,
    },
    clientId: filters.clientId || null,
    storeId: filters.storeId || null,
    meta: {
      companyName: labels.companyName || "Pearl Dynamics",
      reportTitle: labels.knockoffRemaining || "Knockoff Remaining",
      generatedAt: new Date().toISOString(),
      startDate: filters.startDate || null,
      endDate: filters.endDate || null,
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

export const knockoffRemainingExportService = async (filters, res) => {
  const rows = await buildKnockoffRemainingRows(filters);
  const totals = sumTotals(rows);
  const writer = createKnockoffRemainingWriter(filters.format || "xlsx", res);
  const publicRows = rows.map(publicRow);

  for (let i = 0; i < publicRows.length; i += knockoffRemainingExportBatch) {
    await writer.write(publicRows.slice(i, i + knockoffRemainingExportBatch));
  }

  await writer.end({
    total: publicRows.length,
    totals,
    totalsRow: {
      voucherNumber: "GRAND TOTAL",
      openCredit: totals.totalCredit,
    },
    meta: {
      startDate: filters.startDate,
      endDate: filters.endDate,
      printedBy: filters.printedBy,
    },
  });
};
