import {
  imbalanceVoucherTypes,
  imbalanceVouchersDefaultLimit,
  imbalanceVouchersExportCap,
} from "../../../../constants/ImbalanceVouchers.constants.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { PurchaseInvoice } from "../../../transactions/purchaseInovice/purchaseInvoice.model.js";
import { PurchaseReturn } from "../../../transactions/purchaseReturn/purchaseReturn.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../../../transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import { InventoryTransferIn } from "../../../transactions/transferIn/transferIn.model.js";
import { InventoryTransferOut } from "../../../transactions/transferOut/transferOut.model.js";
import { money } from "../../../../utils/number.js";
import { createImbalanceVouchersWriter } from "./imbalanceVouchers.export.js";
import {
  ImbalanceVouchersRepository,
  textOf,
} from "./imbalanceVouchers.repository.js";

const repo = new ImbalanceVouchersRepository();

/**
 * VoucherType → source document open targets.
 * Many posted docs have empty VoucherRef; fall back to code field
 * (e.g. SL283189 → SalesInvoice "283189").
 */
const SOURCE_OPEN = {
  SL: [
    {
      model: SalesInvoice,
      path: "/SalesInvoiceView",
      codeField: "SalesInvoice",
      prefixes: ["SL"],
    },
  ],
  SR: [
    {
      model: SalesInvoiceReturn,
      path: "/SalesReturnInvoiceView",
      codeField: "SalesReturnNumber",
      prefixes: ["SR"],
    },
  ],
  DSL: [
    {
      model: DistrbutorInvoice,
      path: "/DistrbutorInvoiceView",
      codeField: "DitributorInvoiceCode",
      prefixes: ["DSL"],
    },
  ],
  // PR = purchase invoice voucher (PR + PurchaseInvoice)
  PR: [
    {
      model: PurchaseInvoice,
      path: "/PurchaseInvoiceView",
      codeField: "PurchaseInvoice",
      prefixes: ["PR"],
    },
    {
      model: PurchaseReturn,
      path: "/PurchaseReturnView",
      codeField: "PurchaseReturn",
      prefixes: ["PRR", "PR"],
    },
  ],
  // Prr / Pr = purchase return voucher
  PRR: [
    {
      model: PurchaseReturn,
      path: "/PurchaseReturnView",
      codeField: "PurchaseReturn",
      prefixes: ["PRR", "PR"],
    },
  ],
  ETI: [
    {
      model: InventoryTransferIn,
      path: "/TransferInEdit",
      codeField: "TransferCode",
      prefixes: ["ETI"],
    },
  ],
  ETO: [
    {
      model: InventoryTransferOut,
      path: "/TransferOutEdit",
      codeField: "TransferCode",
      prefixes: ["ETO"],
    },
  ],
};

const typeKey = (value) => String(value || "").trim().toUpperCase();

const stripPrefixes = (voucherNumber, prefixes = []) => {
  const raw = String(voucherNumber || "").trim();
  const upper = raw.toUpperCase();
  const ordered = [...prefixes].sort((a, b) => b.length - a.length);
  for (const prefix of ordered) {
    const p = String(prefix || "").toUpperCase();
    if (p && upper.startsWith(p)) return raw.slice(p.length);
  }
  return raw;
};

const attachOpenTargets = async (rows) => {
  const buckets = new Map();
  for (const row of rows) {
    const key = typeKey(row.voucherType);
    if (!SOURCE_OPEN[key] || !row.voucherNumber) continue;
    if (!buckets.has(key)) buckets.set(key, new Set());
    buckets.get(key).add(String(row.voucherNumber).trim());
  }

  const refToOpen = new Map();

  const setOpen = (key, voucherNumber, open) => {
    if (!voucherNumber || !open?.openId || !open?.openPath) return;
    const mapKey = `${key}::${String(voucherNumber).trim().toUpperCase()}`;
    // First match wins (e.g. PR → PurchaseInvoice before PurchaseReturn).
    if (refToOpen.has(mapKey)) return;
    refToOpen.set(mapKey, open);
  };

  await Promise.all(
    [...buckets.entries()].map(async ([key, numbers]) => {
      const configs = SOURCE_OPEN[key] || [];
      const list = [...numbers];
      if (!list.length || !configs.length) return;

      for (const conf of configs) {
        const select = `_id VoucherRef ${conf.codeField}`;
        const codeValues = [
          ...new Set(list.map((n) => stripPrefixes(n, conf.prefixes)).filter(Boolean)),
        ];

        const docs = await conf.model
          .find({
            $or: [
              { VoucherRef: { $in: list } },
              ...(codeValues.length
                ? [{ [conf.codeField]: { $in: codeValues } }]
                : []),
            ],
          })
          .select(select)
          .lean();

        for (const doc of docs) {
          const open = {
            openId: String(doc._id),
            openPath: conf.path,
          };
          const ref = String(doc.VoucherRef || "").trim();
          const code = String(doc[conf.codeField] || "").trim();
          if (ref) setOpen(key, ref, open);
          if (code) {
            for (const prefix of conf.prefixes || []) {
              setOpen(key, `${prefix}${code}`, open);
            }
            setOpen(key, code, open);
          }
        }
      }
    }),
  );

  return rows.map((row) => {
    const key = typeKey(row.voucherType);
    const no = String(row.voucherNumber || "").trim();
    const open = refToOpen.get(`${key}::${no.toUpperCase()}`) || null;
    return {
      ...row,
      openId: open?.openId || null,
      openPath: open?.openPath || null,
    };
  });
};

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
    storeIds: filters.storeIds,
    search: filters.search || "",
    page,
    limit,
    sortBy: filters.sortBy || "voucherDate",
    sortDir: filters.sortDir || "asc",
  });

  const rows = await attachOpenTargets(await attachStores(result.rows));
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
    storeIds: filters.storeIds,
    },
  };
};

export const imbalanceVouchersExportService = async (filters, res) => {
  const result = await repo.aggregateImbalanced({
    startDate: filters.startDate,
    endDate: filters.endDate,
    voucherType: filters.voucherType || null,
    storeId: filters.storeId || null,
    storeIds: filters.storeIds,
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
