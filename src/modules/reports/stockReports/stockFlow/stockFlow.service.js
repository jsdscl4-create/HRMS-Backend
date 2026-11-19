import { AppError } from "../../../../errors/AppError.js";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { asNum, round2 } from "../../../../utils/number.js";
import { idOf } from "../../../../utils/objectId.js";
import { sumStockFlowTotals } from "../../../../utils/stockFlow.js";
import { StockFlowRepository as repo } from "./stockFlow.repository.js";

const MAX_LINE_QTY = 1e9;

const q = (value) => {
  if (value == null || value === "") return 0;
  const raw =
    typeof value === "string" ? value.replace(/,/g, "").trim() : value;
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.abs(n) > MAX_LINE_QTY) return 0;
  return n;
};

const pack = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 1;
};

const fyStartFromDate = (dateStr) => {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  return month >= 7 ? `${year}-07-01` : `${year - 1}-07-01`;
};

const dayBefore = (dateStr) => {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() - 1);
  return d.toISOString().split("T")[0];
};

const rowKey = (storeId, productId) =>
  `${String(storeId || "")}::${String(productId || "")}`;

const emptyBucket = (storeId, productId) => ({
  storeId: String(storeId || ""),
  productId: String(productId || ""),
  openingQty: 0,
  rcThroughStart: 0,
  rcPeriod: 0,
  purchasePeriod: 0,
  dcThroughStart: 0,
  dcPeriod: 0,
  sretThroughStart: 0,
  sretPeriod: 0,
  pretThroughStart: 0,
  pretPeriod: 0,
  adjLessThroughStart: 0,
  adjAddThroughStart: 0,
  adjLessPeriod: 0,
  adjAddPeriod: 0,
});

/**
 * Stock Flow — store × product grain.
 * Formula: Opening + RC + SaleReturn − DC − PurchaseReturn + AdjustIn − AdjustOut = Closing
 * Purchase Box is display-only and never enters opening/closing.
 */
export const stockFlowReportService = async (filters) => {
  const t0 = Date.now();
  const { startDate, endDate, storeIds = [], damage = "Fresh" } = filters || {};

  if (!startDate || !endDate) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.stockFlowDatesRequired,
    );
  }

  const fyStart = fyStartFromDate(startDate);
  if (!fyStart) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.stockFlowInvalidStartDate);
  }

  const dayBeforeStart = dayBefore(startDate);
  const hasOpeningWindow = Boolean(dayBeforeStart && dayBeforeStart >= fyStart);

  const openingDoc = await repo.findOpeningForFy(fyStart);
  const preFrom = openingDoc?.DateStart || fyStart;
  const openingLines = Array.isArray(openingDoc?.InvoetoryData)
    ? openingDoc.InvoetoryData
    : [];

  const periodFrom = startDate;
  const periodTo = endDate;
  const rangeEnd = endDate;
  const throughStartFrom = preFrom;
  const throughStartTo = hasOpeningWindow
    ? dayBeforeStart
    : dayBefore(fyStart);

  const [buckets, products, stores] = await Promise.all([
    repo.loadBuckets({
      storeIds,
      preFrom,
      rangeEnd,
      throughStartFrom,
      throughStartTo,
      periodFrom,
      periodTo,
      damage,
    }),
    repo.findProducts(),
    repo.findStoresByIds(storeIds),
  ]);

  const productMap = new Map(products.map((p) => [String(p._id), p]));
  const storeMap = new Map(stores.map((s) => [String(s._id), s]));
  const byKey = new Map();
  const storeIdSet = new Set(storeIds.map(String));

  const ensure = (storeId, productId) => {
    const sid = String(storeId || "");
    const pid = String(productId || "");
    if (!sid || !pid || pid === "null" || pid === "undefined") return null;
    const key = rowKey(sid, pid);
    if (!byKey.has(key)) byKey.set(key, emptyBucket(sid, pid));
    return byKey.get(key);
  };

  for (const line of openingLines) {
    const productId = idOf(line?.product) || String(line?.product || "");
    const sid = idOf(line?.Store) || String(line?.Store || "");
    if (!productId || !sid) continue;
    if (storeIds.length && !storeIds.includes(sid)) continue;
    storeIdSet.add(sid);
    const b = ensure(sid, productId);
    if (b) b.openingQty += q(line.opneingQty);
  }

  for (const row of buckets.rc || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.rcThroughStart += q(row.throughStart);
    b.rcPeriod += q(row.period);
  }

  for (const row of buckets.purchase || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.purchasePeriod += q(row.period);
  }

  for (const row of buckets.dc || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.dcThroughStart += q(row.throughStart);
    b.dcPeriod += q(row.period);
  }

  for (const row of buckets.salesReturn || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.sretThroughStart += q(row.throughStart);
    b.sretPeriod += q(row.period);
  }

  for (const row of buckets.purchaseReturn || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.pretThroughStart += q(row.throughStart);
    b.pretPeriod += q(row.period);
  }

  for (const row of buckets.adjustment || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.adjLessThroughStart += q(row.throughStartLess);
    b.adjAddThroughStart += q(row.throughStartAdd);
    b.adjLessPeriod += q(row.periodLess);
    b.adjAddPeriod += q(row.periodAdd);
  }

  const missingStoreIds = [...storeIdSet].filter((id) => !storeMap.has(id));
  if (missingStoreIds.length) {
    const extra = await repo.findStoresByIds(missingStoreIds);
    for (const s of extra) storeMap.set(String(s._id), s);
  }

  const rows = [];
  for (const b of byKey.values()) {
    const product = productMap.get(String(b.productId));
    if (!product) continue;

    const store = storeMap.get(String(b.storeId));
    const storeName = store?.StoreName || String(b.storeId);
    const pcs = asNum(product?.PcsinBox) || 1;
    const boxInCarton = pack(product?.BoxinCarton);

    const openingBalance =
      (b.openingQty || 0) +
      (b.rcThroughStart || 0) +
      (b.sretThroughStart || 0) -
      (b.dcThroughStart || 0) -
      (b.pretThroughStart || 0) +
      (b.adjAddThroughStart || 0) -
      (b.adjLessThroughStart || 0);

    const rc = b.rcPeriod || 0;
    const purchased = b.purchasePeriod || 0;
    const dc = b.dcPeriod || 0;
    const saleReturn = b.sretPeriod || 0;
    const purchaseReturn = b.pretPeriod || 0;
    const adjustIn = b.adjAddPeriod || 0;
    const adjustOut = b.adjLessPeriod || 0;

    const closingBalance =
      openingBalance +
      rc +
      saleReturn -
      dc -
      purchaseReturn +
      adjustIn -
      adjustOut;

    const hasData = [
      openingBalance,
      rc,
      purchased,
      dc,
      saleReturn,
      purchaseReturn,
      adjustIn,
      adjustOut,
      closingBalance,
    ].some((n) => q(n) !== 0);
    if (!hasData) continue;

    const tpSale = asNum(product?.TPSale);
    const retailPrice = asNum(product?.RetailPrice);
    const closingValue = Number.isFinite(tpSale * closingBalance)
      ? Number((tpSale * closingBalance).toFixed(2))
      : 0;
    const closingValueWithGst = Number.isFinite(
      (retailPrice / 100) * 18 * closingBalance + tpSale * closingBalance,
    )
      ? Number(
          (
            (retailPrice / 100) * 18 * closingBalance +
            tpSale * closingBalance
          ).toFixed(2),
        )
      : 0;

    const openingBoxes = round2(openingBalance);
    const openingCarton = round2(openingBalance / boxInCarton);
    const openingUnit = round2(openingBalance * pcs);
    const purchasedBoxes = round2(purchased);
    const purchasedCarton = round2(purchased / boxInCarton);
    const purchasedUnit = round2(pcs * purchased);
    const rcBoxes = round2(rc);
    const rcCarton = round2(rc / boxInCarton);
    const rcUnit = round2(pcs * rc);
    const dcBoxes = round2(dc);
    const dcCarton = round2(dc / boxInCarton);
    const dcUnit = round2(pcs * dc);
    const salesReturnBoxes = round2(saleReturn);
    const salesReturnCarton = round2(saleReturn / boxInCarton);
    const salesReturnUnit = round2(pcs * saleReturn);
    const purchaseReturnBoxes = round2(purchaseReturn);
    const purchaseReturnCarton = round2(purchaseReturn / boxInCarton);
    const purchaseReturnUnit = round2(pcs * purchaseReturn);
    const adjAddBoxes = round2(adjustIn);
    const adjAddCarton = round2(adjustIn / boxInCarton);
    const adjAddUnit = round2(pcs * adjustIn);
    const adjLessBoxes = round2(adjustOut);
    const adjLessCarton = round2(adjustOut / boxInCarton);
    const adjLessUnit = round2(pcs * adjustOut);
    const remainingBoxes = round2(closingBalance);
    const remainingCarton = round2(closingBalance / boxInCarton);
    const remainingUnit = round2(closingBalance * pcs);
    const skuCode =
      product?.salesFlowRef || product?.code || product?.mastercode || "";

    rows.push({
      id: `${b.storeId}_${b.productId}`,
      index: 0,
      storeId: b.storeId,
      storeName,
      Department: storeName,
      productId: b.productId,
      productName: product.ProductName,
      skuName: product.ProductName,
      SkuCode: skuCode,
      skuCode,
      boxInCarton: product?.BoxinCarton,
      PcsinBox: product?.PcsinBox,

      openingBalance: openingBoxes,
      totalRCBox: rcBoxes,
      purchasedBoxes,
      purchasedCarton,
      purchasedUnits: purchasedUnit,
      purchasedUnit,
      totalDCBox: dcBoxes,
      totalReturnBox: salesReturnBoxes,
      totalPurchaseReturnBox: purchaseReturnBoxes,
      totalAdjustmentAddBox: adjAddBoxes,
      totalAdjustmentLessBox: adjLessBoxes,
      closingBalance: remainingBoxes,

      TotalopenigQty: openingBoxes,
      TotalopenigCarton: openingCarton,
      TotalopenigUnit: openingUnit,
      openingBoxes,
      openingCarton,
      openingUnit,

      remainingBoxes,
      remainingCartons: remainingCarton,
      remainingCarton,
      remainingUnits: remainingUnit,
      remainingUnit,
      remainingBoxesValue: closingValue,
      remainingBoxesValueWithGst: closingValueWithGst,
      remainingValue: closingValue,
      remainingValueWithGst: closingValueWithGst,

      totalRCCarton: rcCarton,
      totalRCUnit: rcUnit,
      rcBoxes,
      rcCarton,
      rcUnit,
      totalDCCarton: dcCarton,
      totalDCUnits: dcUnit,
      dcBoxes,
      dcCarton,
      dcUnit,
      totalReturnCarton: salesReturnCarton,
      totalReturnUnit: salesReturnUnit,
      salesReturnBoxes,
      salesReturnCarton,
      salesReturnUnit,
      totalPurchaseReturnCarton: purchaseReturnCarton,
      totalPurchaseReturnUnit: purchaseReturnUnit,
      purchaseReturnBoxes,
      purchaseReturnCarton,
      purchaseReturnUnit,
      adjustInCarton: adjAddCarton,
      adjustInUnit: adjAddUnit,
      adjustOutCarton: adjLessCarton,
      adjustOutUnit: adjLessUnit,
      adjAddBoxes,
      adjAddCarton,
      adjAddUnit,
      adjLessBoxes,
      adjLessCarton,
      adjLessUnit,
      closingCarton: remainingCarton,
      closingUnit: remainingUnit,

      // Old UI columns not in new formula — keep 0 so table stays stable
      totalPurchaseBoxes: 0,
      totalPurchaseCarton: 0,
      totalPurchaseUnit: 0,
      transferInBoxes: 0,
      transferInCarton: 0,
      transferInUnit: 0,
      saleBoxes: 0,
      saleCarton: 0,
      saleUnit: 0,
      replacementBoxes: 0,
      replacementCarton: 0,
      replacementUnit: 0,
      transferOutBoxes: 0,
      transferOutCarton: 0,
      transferOutUnit: 0,
    });
  }

  rows.sort((a, b) => {
    const s = String(a.storeName).localeCompare(String(b.storeName));
    if (s !== 0) return s;
    return String(a.productName).localeCompare(String(b.productName));
  });
  rows.forEach((row, index) => {
    row.index = index + 1;
  });

  return {
    rows,
    totals: sumStockFlowTotals(rows),
    meta: {
      fyStart,
      dayBeforeStart,
      hasOpeningWindow,
      throughStartFrom,
      throughStartTo,
      periodFrom,
      periodTo,
      storeCount: storeIdSet.size,
      rcGroups: (buckets.rc || []).length,
      purchaseGroups: (buckets.purchase || []).length,
      dcGroups: (buckets.dc || []).length,
      salesReturnGroups: (buckets.salesReturn || []).length,
      purchaseReturnGroups: (buckets.purchaseReturn || []).length,
      adjustmentGroups: (buckets.adjustment || []).length,
      formula:
        "Opening + RC + SaleReturn - DC - PurchaseReturn + AdjustIn - AdjustOut = Closing (Purchase Box display-only, PostStatus true)",
      ms: Date.now() - t0,
      products: rows.length,
      counts: {
        rows: rows.length,
        stores: storeIdSet.size,
      },
      period: { from: periodFrom, to: periodTo },
    },
  };
};
