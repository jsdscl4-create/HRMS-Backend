import mongoose from "mongoose";
import { addDays } from "../../../utils/date.js";

export const buildRateKey = (product, store) =>
  `${String(product)}_${String(store)}`;

export const isDistributorFlag = (Distributor) =>
  Distributor === true || Distributor === "true";

export const asDay = (value) => String(value || "").trim().slice(0, 10);

/** Inclusive YYYY-MM-DD range: >= start, < day after end. */
export const dayRange = (field, startDate, endDate) => ({
  [field]: {
    $gte: asDay(startDate),
    $lt: addDays(asDay(endDate), 1),
  },
});

export const resolveProductId = (product, nameToId = {}) => {
  const raw = String(product ?? "").trim();
  if (!raw) return "";
  return nameToId[raw] || raw;
};

export const openingQtyOf = (item) =>
  Number(item?.opneingQty ?? item?.openingQty ?? item?.OpeningQty) || 0;

export const openingInventoryLines = (openingInventory) => {
  if (Array.isArray(openingInventory?.InvoetoryData)) {
    return openingInventory.InvoetoryData;
  }
  if (Array.isArray(openingInventory?.InventoryData)) {
    return openingInventory.InventoryData;
  }
  return [];
};

/**
 * Opening per-box rate (Option A):
 * SKU TPPurchase → OpeningRate → legacy opening line per-box field.
 * Used by sales posting and sales-dump cost rates.
 */
export const openingPerBoxRate = (item, tpMap = {}) => {
  const productId = String(item?.product ?? "");
  const fromSku = Number(tpMap[productId]) || 0;
  if (fromSku > 0) return fromSku;
  return (
    Number(item?.opneingQtyValueExclGst ?? item?.openingQtyValueExclGst) || 0
  );
};

/** Opening gross value = openingBoxes × TP (fallback OpeningRate / legacy per-box). */
export const openingLineGrossValue = (item, tpMap = {}) => {
  const qty = Number(item?.opneingQty ?? item?.openingQty) || 0;
  return qty * openingPerBoxRate(item, tpMap);
};

/** Costing opening value = product TPPurchase × opening boxes. */
export const costingOpeningLineGrossValue = (item, tpMap = {}) =>
  openingQtyOf(item) * (Number(tpMap[String(item?.product ?? "")]) || 0);

/**
 * Opening map keyed by productId_store.
 * nameToId maps ProductName → id before keying. Store filter is optional
 * and only used when a caller wants opening rows for one store.
 */
export const buildOpeningMap = (
  inventoryData,
  reqStore,
  tpMap = {},
  nameToId = {},
) => {
  const openingMap = {};
  for (const item of inventoryData || []) {
    if (reqStore && String(item.Store) !== String(reqStore)) continue;
    const product = resolveProductId(item.product, nameToId);
    if (!product) continue;
    const key = buildRateKey(product, item.Store);
    const existing = openingMap[key] || {
      product,
      Store: item.Store,
      openingQty: 0,
      openingValue: 0,
    };
    existing.openingQty +=
      Number(item?.opneingQty ?? item?.openingQty) || 0;
    existing.openingValue += openingLineGrossValue(
      { ...item, product },
      tpMap,
    );
    openingMap[key] = existing;
  }
  return openingMap;
};

export const buildCostingOpeningMap = (
  inventoryData,
  reqStore,
  tpMap = {},
  nameToId = {},
) => {
  const openingMap = {};
  for (const item of inventoryData || []) {
    if (reqStore && String(item.Store) !== String(reqStore)) continue;
    const product = resolveProductId(item.product, nameToId);
    if (!product) continue;
    const key = buildRateKey(product, item.Store);
    const existing = openingMap[key] || {
      product,
      Store: item.Store,
      openingQty: 0,
      openingValue: 0,
    };
    existing.openingQty += openingQtyOf(item);
    existing.openingValue += costingOpeningLineGrossValue(
      { ...item, product },
      tpMap,
    );
    openingMap[key] = existing;
  }
  return openingMap;
};

const productRows = (rateMap, productId) => {
  const rows = [];
  for (const val of Object.values(rateMap || {})) {
    if (!val || typeof val !== "object") continue;
    if (String(val.product ?? "") === productId) rows.push(val);
  }
  return rows;
};

/** Product+store rate, else that product's all-store weighted average. */
export const getRateInfo = (rateMap, product, store) => {
  if (!product) return null;
  const productId = String(product);
  const direct = rateMap?.[buildRateKey(productId, store)];
  if (direct && Number(direct.ratePerBox) > 0) return direct;

  const rows = productRows(rateMap, productId);
  let qty = 0;
  let value = 0;
  let openingQty = 0;
  let openingValue = 0;
  let purchaseQty = 0;
  let purchaseValue = 0;
  for (const row of rows) {
    qty += Number(row.combinedQty) || 0;
    value += Number(row.combinedValue) || 0;
    openingQty += Number(row.openingQty) || 0;
    openingValue += Number(row.openingValue) || 0;
    purchaseQty += Number(row.purchaseQty) || 0;
    purchaseValue += Number(row.purchaseValue) || 0;
  }
  if (!(qty > 0) || !(value > 0)) return null;
  const ratePerBox = value / qty;
  if (!(ratePerBox > 0)) return null;
  return {
    product: productId,
    Store: store,
    ratePerBox: Number(Number(ratePerBox).toFixed(4)),
    openingQty,
    openingValue,
    purchaseQty,
    purchaseValue,
    combinedQty: qty,
    combinedValue: value,
    invoiceCount: 0,
    usedAllStoreAverage: true,
  };
};

/** Costing lookup: exact product + store, else any positive rate for the same product. */
export const getCostingRateInfo = (rateMap, product, store) => {
  if (!product) return null;
  const productId = String(product);
  const direct = rateMap?.[buildRateKey(productId, store)];
  if (direct && Number(direct.ratePerBox) > 0) return direct;

  const fallback = productRows(rateMap, productId).find(
    (row) => Number(row.ratePerBox) > 0,
  );
  if (!fallback) return direct || null;
  return {
    ...fallback,
    product: productId,
    Store: store,
    usedProductFallback: true,
  };
};

export const lineCostFromRate = (ratePerBox, boxes, discountPercentage) => {
  const rate = Number(ratePerBox) || 0;
  const qty = Number(boxes) || 0;
  const disc = Number(discountPercentage) || 0;
  const grossCost = rate * qty;
  const cost = Number((grossCost - (grossCost / 100) * disc).toFixed(4));
  const netRate = Number((rate - (rate / 100) * disc).toFixed(4));
  return { cost, netRate, discountPercentage: disc };
};

export const buildVoucherLine = (
  product,
  boxes,
  rateMap,
  store,
  discountMap,
  nameToId = {},
  tpMap = {},
) => {
  const raw = String(product || "");
  const productKey = nameToId[raw] || raw;
  const discountPercentage =
    Number(discountMap[productKey] ?? discountMap[raw]) || 0;
  const avgInfo =
    getRateInfo(rateMap, productKey, store) ||
    getRateInfo(rateMap, raw, store);
  const tpRate = Number(tpMap[productKey] ?? tpMap[raw]) || 0;
  const rateInfo =
    avgInfo && Number(avgInfo.ratePerBox) > 0
      ? avgInfo
      : tpRate > 0
        ? {
            ratePerBox: tpRate,
            openingQty: 0,
            openingValue: 0,
            purchaseQty: 0,
            purchaseValue: 0,
          }
        : null;
  const qty = Number(boxes) || 0;
  if (!rateInfo || !(Number(rateInfo.ratePerBox) > 0)) {
    return {
      product: productKey || raw,
      boxes: qty,
      rate: 0,
      discountPercentage,
      cost: 0,
      missingRate: qty > 0,
      openingQty: 0,
      openingValue: 0,
      purchaseQty: 0,
      purchaseValue: 0,
    };
  }
  const { cost, netRate } = lineCostFromRate(
    rateInfo.ratePerBox,
    qty,
    discountPercentage,
  );
  return {
    product: productKey || raw,
    boxes: qty,
    rate: netRate,
    discountPercentage,
    cost,
    missingRate: false,
    openingQty: Number(rateInfo.openingQty) || 0,
    openingValue: Number(rateInfo.openingValue) || 0,
    purchaseQty: Number(rateInfo.purchaseQty) || 0,
    purchaseValue: Number(rateInfo.purchaseValue) || 0,
  };
};

/** Costing line cost. Missing positive rate costs 0. */
export const buildCostingVoucherLine = (
  product,
  boxes,
  rateMap,
  store,
  discountMap,
  nameToId = {},
) => {
  const raw = String(product || "");
  const productKey = nameToId[raw] || raw;
  const discountPercentage =
    Number(discountMap[productKey] ?? discountMap[raw]) || 0;
  const rateInfo =
    getCostingRateInfo(rateMap, productKey, store) ||
    getCostingRateInfo(rateMap, raw, store);
  const qty = Number(boxes) || 0;
  if (!rateInfo || !(Number(rateInfo.ratePerBox) > 0)) {
    return {
      product: productKey || raw,
      boxes: qty,
      rate: 0,
      discountPercentage,
      cost: 0,
      missingRate: qty > 0,
      openingQty: 0,
      openingValue: 0,
      purchaseQty: 0,
      purchaseValue: 0,
    };
  }
  const { cost, netRate } = lineCostFromRate(
    rateInfo.ratePerBox,
    qty,
    discountPercentage,
  );
  return {
    product: productKey || raw,
    boxes: qty,
    rate: netRate,
    discountPercentage,
    cost,
    missingRate: false,
    openingQty: Number(rateInfo.openingQty) || 0,
    openingValue: Number(rateInfo.openingValue) || 0,
    purchaseQty: Number(rateInfo.purchaseQty) || 0,
    purchaseValue: Number(rateInfo.purchaseValue) || 0,
  };
};

/** DC boxes: DeliveredBox ?? totalBox ?? box. 0 is a real delivered qty. */
export const dcLineBoxes = (item) => {
  const raw = item?.DeliveredBox ?? item?.totalBox ?? item?.box ?? 0;
  return Number(raw) || 0;
};

export const salesLineBoxes = (item) =>
  Number(item?.totalBox) || Number(item?.box) || 0;

/**
 * Classify a sales return as distributor vs normal.
 * Identifying fields: isDistributor, then ClientModel, then Client in distrbutors.
 */
export const isDistributorReturnDoc = (doc, distributorIds = new Set()) => {
  if (doc?.isDistributor === true || doc?.isDistributor === "true") return true;
  if (doc?.isDistributor === false || doc?.isDistributor === "false") {
    return false;
  }
  const model = String(doc?.ClientModel || "").trim();
  if (model === "Distrbutor") return true;
  if (model === "customers") return false;
  return distributorIds.has(String(doc?.Client ?? ""));
};

export const replaceVouchers = async (Voucher, voucherNumbers, doc) => {
  const deleted = await Voucher.deleteMany({
    VoucherNumber: mongoose.trusted({ $in: voucherNumbers }),
  });
  const created = await Voucher.create(doc);
  return { deletedCount: deleted?.deletedCount || 0, created };
};

/** Delete the old cost voucher numbers, then create the replacement. */
export const replaceCostVoucher = async (Voucher, voucherNumbers, doc) => {
  const numbers = [...new Set((voucherNumbers || []).filter(Boolean).map(String))];
  const deleted = numbers.length
    ? await Voucher.deleteMany({
        VoucherNumber: mongoose.trusted({ $in: numbers }),
      })
    : { deletedCount: 0 };
  const created = await Voucher.create(doc);
  return { deletedCount: deleted?.deletedCount || 0, created };
};

/**
 * All deletes + ordered insertMany in one session.withTransaction.
 * Errors throw so the transaction aborts and old vouchers remain.
 */
export const applyVoucherWrites = async (
  Voucher,
  { deleteNumbers = [], docs = [] } = {},
  chunkSize = 400,
) => {
  const uniqueDeletes = [
    ...new Set((deleteNumbers || []).filter(Boolean).map(String)),
  ];
  const insertDocs = Array.isArray(docs) ? docs : [];
  const session = await mongoose.startSession();
  let insertedCount = 0;
  try {
    await session.withTransaction(async () => {
      insertedCount = 0;
      for (let i = 0; i < uniqueDeletes.length; i += chunkSize) {
        const chunk = uniqueDeletes.slice(i, i + chunkSize);
        await Voucher.deleteMany(
          { VoucherNumber: mongoose.trusted({ $in: chunk }) },
          { session },
        );
      }
      for (let i = 0; i < insertDocs.length; i += chunkSize) {
        const chunk = insertDocs.slice(i, i + chunkSize);
        const inserted = await Voucher.insertMany(chunk, {
          session,
          ordered: true,
        });
        insertedCount += inserted.length;
      }
    });
  } finally {
    await session.endSession();
  }
  return { insertedCount };
};

/** @deprecated Use applyVoucherWrites — kept so older imports still resolve. */
export const bulkReplaceVouchers = async (Voucher, items, chunkSize = 400) => {
  const deleteNumbers = [];
  const docs = [];
  for (const item of items || []) {
    for (const number of item.deleteNumbers || []) {
      if (number) deleteNumbers.push(String(number));
    }
    if (item.doc) docs.push(item.doc);
  }
  return applyVoucherWrites(Voucher, { deleteNumbers, docs }, chunkSize);
};

export const buildProductMaps = async (Sku) => {
  const products = await Sku.find(
    {},
    {
      PurchaseDiscountPer: 1,
      ProductName: 1,
      TPPurchase: 1,
      OpeningRate: 1,
    },
  ).lean();
  const discountMap = {};
  const nameToId = {};
  /** productId → TP for opening value (TPPurchase → OpeningRate). */
  const tpMap = {};
  const productNameMap = {};
  for (const product of products) {
    const id = String(product._id);
    const disc = Number(product.PurchaseDiscountPer) || 0;
    const tp =
      Number(product.TPPurchase) || Number(product.OpeningRate) || 0;
    discountMap[id] = disc;
    tpMap[id] = tp;
    productNameMap[id] = product.ProductName || id;
    if (product.ProductName) {
      const name = String(product.ProductName);
      discountMap[name] = disc;
      tpMap[name] = tp;
      nameToId[name] = id;
    }
  }
  return { discountMap, nameToId, tpMap, productNameMap };
};

/** Costing TP map uses product TPPurchase only. */
export const buildCostingProductMaps = async (Sku) => {
  const maps = await buildProductMaps(Sku);
  const products = await Sku.find({}, { TPPurchase: 1, ProductName: 1 }).lean();
  const tpMap = {};
  for (const product of products) {
    const id = String(product._id);
    const tp = Number(product.TPPurchase) || 0;
    tpMap[id] = tp;
    if (product.ProductName) tpMap[String(product.ProductName)] = tp;
  }
  return { ...maps, tpMap };
};

/**
 * Merge opening + purchase rows into rateMap.
 * purchaseRows: { product, Store, totalGrossAmount, totalBox, invoiceCount? }
 */
export const mergeOpeningAndPurchases = (
  openingMap,
  purchaseRows = [],
  nameToId = {},
  tpMap = {},
  byTpPurchase = false,
) => {
  const mergedMap = {};
  for (const item of purchaseRows) {
    const product = resolveProductId(item.product, nameToId);
    if (!product) continue;
    const key = buildRateKey(product, item.Store);
    const existing = mergedMap[key] || {
      product,
      Store: item.Store,
      totalGrossAmount: 0,
      totalBox: 0,
      invoiceCount: 0,
    };
    existing.totalGrossAmount += Number(item.totalGrossAmount) || 0;
    existing.totalBox += Number(item.totalBox) || 0;
    existing.invoiceCount += Number(item.invoiceCount) || 0;
    mergedMap[key] = existing;
  }

  const rateMap = {};
  for (const [key, item] of Object.entries(mergedMap)) {
    const opening = openingMap[key] || { openingQty: 0, openingValue: 0 };
    const combinedQty = opening.openingQty + item.totalBox;
    const combinedValue = opening.openingValue + item.totalGrossAmount;
    const avgRate = combinedQty > 0 ? combinedValue / combinedQty : 0;
    const ratePerBox = byTpPurchase
      ? Number(tpMap[item.product]) || 0
      : avgRate;
    rateMap[key] = {
      product: item.product,
      Store: item.Store,
      ratePerBox: Number(Number(ratePerBox).toFixed(4)),
      openingQty: opening.openingQty,
      openingValue: opening.openingValue,
      purchaseQty: item.totalBox,
      purchaseValue: item.totalGrossAmount,
      combinedQty,
      combinedValue,
      invoiceCount: item.invoiceCount || 0,
    };
  }

  for (const [key, opening] of Object.entries(openingMap || {})) {
    if (rateMap[key]) continue;
    if (!(opening.openingQty > 0)) continue;
    const product = opening.product || key.split("_")[0];
    const Store = opening.Store ?? key.slice(String(product).length + 1);
    const avgRate =
      opening.openingQty > 0 ? opening.openingValue / opening.openingQty : 0;
    const ratePerBox = byTpPurchase ? Number(tpMap[product]) || 0 : avgRate;
    rateMap[key] = {
      product,
      Store,
      ratePerBox: Number(Number(ratePerBox).toFixed(4)),
      openingQty: opening.openingQty,
      openingValue: opening.openingValue,
      purchaseQty: 0,
      purchaseValue: 0,
      combinedQty: opening.openingQty,
      combinedValue: opening.openingValue,
      invoiceCount: 0,
    };
  }

  return rateMap;
};

export const ensureSoldProductsOnRateMap = (
  rateMap,
  soldRows = [],
  nameToId = {},
  tpMap = {},
  byTpPurchase = false,
) => {
  for (const row of soldRows) {
    const product = resolveProductId(row.product, nameToId);
    if (!product) continue;
    const key = buildRateKey(product, row.Store);
    if (rateMap[key]) continue;
    const ratePerBox = byTpPurchase ? Number(tpMap[product]) || 0 : 0;
    rateMap[key] = {
      product,
      Store: row.Store,
      ratePerBox: Number(Number(ratePerBox).toFixed(4)),
      openingQty: 0,
      openingValue: 0,
      purchaseQty: 0,
      purchaseValue: 0,
      combinedQty: 0,
      combinedValue: 0,
      invoiceCount: 0,
    };
  }
  return rateMap;
};

/** Build rateMap from FE avg-rate rows (avgRate || ratePerBox). */
export const rateMapFromAvgRateData = (rateData = [], nameToId = {}) => {
  const rateMap = {};
  for (const item of rateData) {
    const product = resolveProductId(item.product, nameToId);
    const key = buildRateKey(product, item.Store);
    const ratePerBox = Number(item.avgRate ?? item.ratePerBox) || 0;
    rateMap[key] = {
      product,
      Store: item.Store,
      ratePerBox,
      openingQty: Number(item.openingQty) || 0,
      openingValue: Number(item.openingValue) || 0,
      purchaseQty: Number(item.purchaseQty) || 0,
      purchaseValue: Number(item.purchaseValue) || 0,
      combinedQty: Number(item.totalBox ?? item.combinedQty) || 0,
      combinedValue: Number(item.totalGrossAmount ?? item.combinedValue) || 0,
    };
  }
  return rateMap;
};
