import mongoose from "mongoose";

export const buildRateKey = (product, store) =>
  `${String(product)}_${String(store)}`;

export const isDistributorFlag = (Distributor) =>
  Distributor === true || Distributor === "true";

/**
 * Opening per-box rate (Option A):
 * SKU TPPurchase → OpeningRate → legacy opening line per-box field.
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

export const buildOpeningMap = (inventoryData, reqStore, tpMap = {}) => {
  const openingMap = {};
  for (const item of inventoryData || []) {
    if (reqStore && String(item.Store) !== String(reqStore)) continue;
    const key = buildRateKey(item.product, item.Store);
    const existing = openingMap[key] || { openingQty: 0, openingValue: 0 };
    existing.openingQty +=
      Number(item?.opneingQty ?? item?.openingQty) || 0;
    existing.openingValue += openingLineGrossValue(item, tpMap);
    openingMap[key] = existing;
  }
  return openingMap;
};

/** Exact product_store first, else any same-product key with ratePerBox > 0. */
export const getRateInfo = (rateMap, product, store) => {
  if (!product) return null;
  const productId = String(product);
  const direct = rateMap[buildRateKey(productId, store)];
  if (direct && Number(direct.ratePerBox) > 0) return direct;

  const prefix = `${productId}_`;
  for (const [key, val] of Object.entries(rateMap || {})) {
    if (
      (key === productId || key.startsWith(prefix)) &&
      Number(val?.ratePerBox) > 0
    ) {
      return val;
    }
  }
  return null;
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
) => {
  const raw = String(product || "");
  const productKey = nameToId[raw] || raw;
  const discountPercentage =
    Number(discountMap[productKey] ?? discountMap[raw]) || 0;
  const rateInfo =
    getRateInfo(rateMap, productKey, store) ||
    getRateInfo(rateMap, raw, store);
  if (!rateInfo || !(Number(rateInfo.ratePerBox) > 0)) {
    return { product, boxes, rate: 0, discountPercentage, cost: 0 };
  }
  const { cost, netRate } = lineCostFromRate(
    rateInfo.ratePerBox,
    boxes,
    discountPercentage,
  );
  return { product, boxes, rate: netRate, discountPercentage, cost };
};

export const replaceVouchers = async (Voucher, voucherNumbers, doc) => {
  // sanitizeFilter strips bare $in — must trust (same as other voucher modules)
  const deleted = await Voucher.deleteMany({
    VoucherNumber: mongoose.trusted({ $in: voucherNumbers }),
  });
  const created = await Voucher.create(doc);
  return { deletedCount: deleted?.deletedCount || 0, created };
};


export const bulkReplaceVouchers = async (Voucher, items, chunkSize = 400) => {
  const deleteNumbers = [];
  const docs = [];
  for (const item of items || []) {
    for (const number of item.deleteNumbers || []) {
      if (number) deleteNumbers.push(String(number));
    }
    if (item.doc) docs.push(item.doc);
  }
  const uniqueDeletes = [...new Set(deleteNumbers)];
  let deletedCount = 0;
  for (let i = 0; i < uniqueDeletes.length; i += chunkSize) {
    const chunk = uniqueDeletes.slice(i, i + chunkSize);
    const deleted = await Voucher.deleteMany({
      VoucherNumber: mongoose.trusted({ $in: chunk }),
    });
    deletedCount += deleted?.deletedCount || 0;
  }
  let insertedCount = 0;
  for (let i = 0; i < docs.length; i += chunkSize) {
    const chunk = docs.slice(i, i + chunkSize);
    try {
      const inserted = await Voucher.insertMany(chunk, { ordered: false });
      insertedCount += inserted?.length || chunk.length;
    } catch (err) {
      // ordered:false still throws AggregateError but inserts valid docs
      const n = err?.insertedDocs?.length ?? err?.results?.length;
      if (Number.isFinite(n)) insertedCount += n;
      else throw err;
    }
  }
  return { deletedCount, insertedCount };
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
  for (const product of products) {
    const id = String(product._id);
    const disc = Number(product.PurchaseDiscountPer) || 0;
    const tp =
      Number(product.TPPurchase) || Number(product.OpeningRate) || 0;
    discountMap[id] = disc;
    tpMap[id] = tp;
    if (product.ProductName) {
      const name = String(product.ProductName);
      discountMap[name] = disc;
      tpMap[name] = tp;
      nameToId[name] = id;
    }
  }
  return { discountMap, nameToId, tpMap };
};

/**
 * Merge opening + purchase rows into rateMap.
 * purchaseRows: { product, Store, totalGrossAmount, totalBox, invoiceCount? }
 */
export const mergeOpeningAndPurchases = (openingMap, purchaseRows = []) => {
  const mergedMap = {};
  for (const item of purchaseRows) {
    const key = buildRateKey(item.product, item.Store);
    const existing = mergedMap[key] || {
      product: item.product,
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
    const ratePerBox = combinedQty > 0 ? combinedValue / combinedQty : 0;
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
    const [product, Store] = key.split("_");
    const ratePerBox =
      opening.openingQty > 0 ? opening.openingValue / opening.openingQty : 0;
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

/** Build rateMap from FE avg-rate rows (avgRate || ratePerBox). */
export const rateMapFromAvgRateData = (rateData = []) => {
  const rateMap = {};
  for (const item of rateData) {
    const key = buildRateKey(item.product, item.Store);
    const ratePerBox = Number(item.avgRate ?? item.ratePerBox) || 0;
    rateMap[key] = {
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
