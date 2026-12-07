import {
  imbalanceVoucherTypes,
  imbalanceVouchersDefaultLimit,
  imbalanceVouchersExportCap,
} from "../../../../constants/ImbalanceVouchers.constants.js";
import { money } from "../../../../utils/number.js";
import { createImbalanceVouchersWriter } from "./imbalanceVouchers.export.js";
import {
  ImbalanceVouchersRepository,
  textOf,
} from "./imbalanceVouchers.repository.js";

const repo = new ImbalanceVouchersRepository();

const formatLedgerDate = (dateString) => {
  const raw = textOf(dateString).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const date = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(date.getTime())) return raw;
  return date
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .replace(",", "");
};

const storeLabel = (store) => {
  if (!store) return "";
  const name = textOf(store.StoreName);
  const code = textOf(store.code);
  if (name && code) return `${name} (${code})`;
  return name || code || String(store._id || "");
};

const attachStores = async (rows) => {
  const ids = [];
  for (const row of rows) {
    for (const id of row.storeIds || []) {
      if (id) ids.push(String(id));
    }
  }
  const stores = await repo.findStoresByIds(ids);
  const storeMap = new Map(stores.map((s) => [String(s._id), s]));

  return rows.map((row) => {
    const names = (row.storeIds || [])
      .map((id) => storeLabel(storeMap.get(String(id))))
      .filter(Boolean);
    const unique = [...new Set(names)];
    return {
      id: String(row._id),
      voucherNumber: textOf(row.voucherNumber),
      voucherType: textOf(row.voucherType),
      voucherDateRaw: textOf(row.voucherDateRaw).slice(0, 10),
      voucherDate: formatLedgerDate(row.voucherDateRaw),
      storeName: unique.join(", ") || "—",
      lineCount: Number(row.lineCount) || 0,
      debitSum: money(row.debitSum),
      creditSum: money(row.creditSum),
      difference: money(row.difference),
    };
  });
};

export const imbalanceVouchersLookupsService = async () => {
  const stores = await repo.findStores();
  return {
    stores: stores.map((store) => ({
      value: String(store._id),
      label: storeLabel(store) || String(store._id),
    })),
    voucherTypes: imbalanceVoucherTypes.map((type) => ({
      value: type,
      label: type,
    })),
  };
};

export const imbalanceVouchersService = async (filters = {}) => {
  const page = Number(filters.page) || 1;
  const limit = Number(filters.limit) || imbalanceVouchersDefaultLimit;
  const result = await repo.aggregateImbalanced({
    startDate: filters.startDate,
    endDate: filters.endDate,
    voucherType: filters.voucherType || null,
    storeId: filters.storeId || null,
    search: filters.search || "",
    page,
    limit,
    sortBy: filters.sortBy || "voucherDate",
    sortDir: filters.sortDir || "asc",
  });

  const rows = await attachStores(result.rows);
  return {
    rows,
    total: result.total,
    page,
    limit,
    totals: {
      debitSum: money(result.totals.debitSum),
      creditSum: money(result.totals.creditSum),
      difference: money(result.totals.difference),
      vouchers: Number(result.totals.vouchers) || 0,
    },
    meta: {
      startDate: filters.startDate,
      endDate: filters.endDate,
      voucherType: filters.voucherType || null,
      storeId: filters.storeId || null,
    },
  };
};

export const imbalanceVouchersExportService = async (filters, res) => {
  const result = await repo.aggregateImbalanced({
    startDate: filters.startDate,
    endDate: filters.endDate,
    voucherType: filters.voucherType || null,
    storeId: filters.storeId || null,
    search: filters.search || "",
    page: 1,
    limit: imbalanceVouchersExportCap,
    sortBy: filters.sortBy || "voucherDate",
    sortDir: filters.sortDir || "asc",
    forExport: true,
    exportCap: imbalanceVouchersExportCap,
  });
  const rows = await attachStores(result.rows);
  const writer = await createImbalanceVouchersWriter(res);
  await writer.write(rows);
  await writer.end();
};
