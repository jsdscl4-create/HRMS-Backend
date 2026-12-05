// import { AppError } from "../../../../errors/AppError.js";
// import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
// import { labels } from "../../../../labels/index.js";
// import { addDays, fyJuly1FromDay } from "../../../../utils/date.js";
// import { asNum, round2 } from "../../../../utils/number.js";
// import { idOf } from "../../../../utils/objectId.js";
// import { sumStockFlowTotals } from "../../../../utils/stockFlow.js";
// import { StockFlowRepository as repo } from "./stockFlow.repository.js";

// const MAX_LINE_QTY = 1e9;

// const q = (value) => {
//   if (value == null || value === "") return 0;
//   const raw =
//     typeof value === "string" ? value.replace(/,/g, "").trim() : value;
//   const n = Number(raw);
//   if (!Number.isFinite(n) || Math.abs(n) > MAX_LINE_QTY) return 0;
//   return n;
// };

// const pack = (value) => {
//   const n = Number(value);
//   return Number.isFinite(n) && n > 0 ? n : 1;
// };

// /** Calendar-safe FY start / day-before (avoid local/UTC Date shift). */
// const fyStartFromDate = (dateStr) => {
//   const day = String(dateStr || "").slice(0, 10);
//   if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
//   return fyJuly1FromDay(day);
// };

// const dayBefore = (dateStr) => {
//   const day = String(dateStr || "").slice(0, 10);
//   if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
//   return addDays(day, -1);
// };

// const rowKey = (storeId, productId) =>
//   `${String(storeId || "")}::${String(productId || "")}`;

// const emptyBucket = (storeId, productId) => ({
//   storeId: String(storeId || ""),
//   productId: String(productId || ""),
//   openingQty: 0,
//   rcThroughStart: 0,
//   rcPeriod: 0,
//   purchaseThroughStart: 0,
//   purchasePeriod: 0,
//   saleThroughStart: 0,
//   salePeriod: 0,
//   dcThroughStart: 0,
//   dcPeriod: 0,
//   sretThroughStart: 0,
//   sretPeriod: 0,
//   pretThroughStart: 0,
//   pretPeriod: 0,
//   adjLessThroughStart: 0,
//   adjAddThroughStart: 0,
//   adjLessPeriod: 0,
//   adjAddPeriod: 0,
//   toutThroughStart: 0,
//   toutPeriod: 0,
//   tinThroughStart: 0,
//   tinPeriod: 0,
//   replThroughStart: 0,
//   replPeriod: 0,
// });

// /** Stock-in switched from Purchase Invoice → RC on this date (New Stock Flow). */
// const RC_STOCK_IN_CUTOVER = "2026-09-15";
// const PURCHASE_OPEN_LAST_DAY = "2026-09-14";

// /**
//  * Stock Flow — store × product grain (aligned with NewStockFlowReportController).
//  * Opening stock-in: Purchase before 2026-09-15, RC from 2026-09-15 onward.
//  * Period Remaining: RC (not purchase). Purchase Box is period display only.
//  * Formula (NewStockFlow): Opening + RC + TransferIn + SaleReturn − DC − Sale
//  *   − TransferOut − Replacement(productFrom/totalBoxesTo) − PurchaseReturn
//  *   + AdjustIn − AdjustOut = Closing
//  */
// export const stockFlowReportService = async (filters) => {
//   const t0 = Date.now();
//   const { startDate, endDate, storeIds = [], damage = "Fresh" } = filters || {};

//   if (!startDate || !endDate) {
//     throw new AppError(
//       HTTP_STATUS.BAD_REQUEST,
//       labels.stockFlowDatesRequired,
//     );
//   }

//   const fyStart = fyStartFromDate(startDate);
//   if (!fyStart) {
//     throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.stockFlowInvalidStartDate);
//   }

//   const dayBeforeStart = dayBefore(startDate);

//   const openingDoc = await repo.findOpeningForStart(startDate);
//   const preFrom = openingDoc?.DateStart || fyStart;
//   const openingLines = Array.isArray(openingDoc?.InvoetoryData)
//     ? openingDoc.InvoetoryData
//     : [];

//   const periodFrom = startDate;
//   const periodTo = endDate;
//   const rangeEnd = endDate;
//   const throughStartFrom = preFrom;
//   const throughStartTo =
//     dayBeforeStart && dayBeforeStart >= String(preFrom) ? dayBeforeStart : null;

//   // Before 15 Sep 2026 stock-in is purchase invoice; from that date it is RC.
//   const purchaseOpenTo =
//     throughStartTo && throughStartTo < PURCHASE_OPEN_LAST_DAY
//       ? throughStartTo
//       : throughStartTo
//         ? PURCHASE_OPEN_LAST_DAY
//         : null;
//   const rcOpenFrom =
//     throughStartFrom > RC_STOCK_IN_CUTOVER
//       ? throughStartFrom
//       : RC_STOCK_IN_CUTOVER;

//   // Resolve stores first so we can skip unused Sale/DC scans (non-PCL speed).
//   const [products, stores] = await Promise.all([
//     repo.findProducts(),
//     repo.findStoresByIds(storeIds),
//   ]);
//   const productMap = new Map(products.map((p) => [String(p._id), p]));
//   const storeMap = new Map(stores.map((s) => [String(s._id), s]));

//   // PCL (StockWithoutTax) sells via DC; company/non-PCL via Sales Invoice.
//   // When the selection is uniform, skip the unused heavy aggregate.
//   const storeFlags = stores.map((s) => Boolean(s.StockWithoutTax));
//   const allPcl = storeFlags.length > 0 && storeFlags.every(Boolean);
//   const allNonPcl = storeFlags.length > 0 && storeFlags.every((f) => !f);
//   const skipSales = allPcl;
//   const skipDc = allNonPcl;

//   const buckets = await repo.loadBuckets({
//     storeIds,
//     preFrom,
//     rangeEnd,
//     throughStartFrom,
//     throughStartTo,
//     periodFrom,
//     periodTo,
//     damage,
//     rcOpenFrom,
//     purchaseOpenTo,
//     skipSales,
//     skipDc,
//   });

//   const byKey = new Map();
//   const storeIdSet = new Set(storeIds.map(String));

//   const ensure = (storeId, productId) => {
//     const sid = String(storeId || "");
//     const pid = String(productId || "");
//     if (!sid || !pid || pid === "null" || pid === "undefined") return null;
//     const key = rowKey(sid, pid);
//     if (!byKey.has(key)) byKey.set(key, emptyBucket(sid, pid));
//     return byKey.get(key);
//   };

//   // Always list every SKU for selected store(s) — even with no opening / movement.
//   for (const sid of storeIds) {
//     for (const product of products) {
//       ensure(sid, product._id);
//     }
//   }

//   for (const line of openingLines) {
//     const productId = idOf(line?.product) || String(line?.product || "");
//     const sid = idOf(line?.Store) || String(line?.Store || "");
//     if (!productId || !sid) continue;
//     if (storeIds.length && !storeIds.includes(sid)) continue;
//     storeIdSet.add(sid);
//     const b = ensure(sid, productId);
//     if (b) b.openingQty += q(line.opneingQty);
//   }

//   for (const row of buckets.rc || []) {
//     const sid = row._id?.storeId;
//     const pid = row._id?.productId;
//     if (sid) storeIdSet.add(String(sid));
//     const b = ensure(sid, pid);
//     if (!b) continue;
//     b.rcThroughStart += q(row.throughStart);
//     b.rcPeriod += q(row.period);
//   }

//   for (const row of buckets.purchase || []) {
//     const sid = row._id?.storeId;
//     const pid = row._id?.productId;
//     if (sid) storeIdSet.add(String(sid));
//     const b = ensure(sid, pid);
//     if (!b) continue;
//     b.purchaseThroughStart += q(row.throughStart);
//     b.purchasePeriod += q(row.period);
//   }

//   for (const row of buckets.sales || []) {
//     const sid = row._id?.storeId;
//     const pid = row._id?.productId;
//     if (sid) storeIdSet.add(String(sid));
//     const b = ensure(sid, pid);
//     if (!b) continue;
//     b.saleThroughStart += q(row.throughStart);
//     b.salePeriod += q(row.period);
//   }

//   for (const row of buckets.dc || []) {
//     const sid = row._id?.storeId;
//     const pid = row._id?.productId;
//     if (sid) storeIdSet.add(String(sid));
//     const b = ensure(sid, pid);
//     if (!b) continue;
//     b.dcThroughStart += q(row.throughStart);
//     b.dcPeriod += q(row.period);
//   }

//   for (const row of buckets.salesReturn || []) {
//     const sid = row._id?.storeId;
//     const pid = row._id?.productId;
//     if (sid) storeIdSet.add(String(sid));
//     const b = ensure(sid, pid);
//     if (!b) continue;
//     b.sretThroughStart += q(row.throughStart);
//     b.sretPeriod += q(row.period);
//   }

//   for (const row of buckets.purchaseReturn || []) {
//     const sid = row._id?.storeId;
//     const pid = row._id?.productId;
//     if (sid) storeIdSet.add(String(sid));
//     const b = ensure(sid, pid);
//     if (!b) continue;
//     b.pretThroughStart += q(row.throughStart);
//     b.pretPeriod += q(row.period);
//   }

//   for (const row of buckets.adjustment || []) {
//     const sid = row._id?.storeId;
//     const pid = row._id?.productId;
//     if (sid) storeIdSet.add(String(sid));
//     const b = ensure(sid, pid);
//     if (!b) continue;
//     b.adjLessThroughStart += q(row.throughStartLess);
//     b.adjAddThroughStart += q(row.throughStartAdd);
//     b.adjLessPeriod += q(row.periodLess);
//     b.adjAddPeriod += q(row.periodAdd);
//   }

//   for (const row of buckets.transferOut || []) {
//     const sid = row._id?.storeId;
//     const pid = row._id?.productId;
//     if (sid) storeIdSet.add(String(sid));
//     const b = ensure(sid, pid);
//     if (!b) continue;
//     b.toutThroughStart += q(row.throughStart);
//     b.toutPeriod += q(row.period);
//   }

//   for (const row of buckets.transferIn || []) {
//     const sid = row._id?.storeId;
//     const pid = row._id?.productId;
//     if (sid) storeIdSet.add(String(sid));
//     const b = ensure(sid, pid);
//     if (!b) continue;
//     b.tinThroughStart += q(row.throughStart);
//     b.tinPeriod += q(row.period);
//   }

//   for (const row of buckets.replacement || []) {
//     const sid = row._id?.storeId;
//     const pid = row._id?.productId;
//     if (sid) storeIdSet.add(String(sid));
//     const b = ensure(sid, pid);
//     if (!b) continue;
//     b.replThroughStart += q(row.throughStart);
//     b.replPeriod += q(row.period);
//   }

//   const missingStoreIds = [...storeIdSet].filter((id) => !storeMap.has(id));
//   if (missingStoreIds.length) {
//     const extra = await repo.findStoresByIds(missingStoreIds);
//     for (const s of extra) storeMap.set(String(s._id), s);
//   }

//   const rows = [];
//   for (const b of byKey.values()) {
//     const product = productMap.get(String(b.productId));
//     if (!product) continue;

//     const store = storeMap.get(String(b.storeId));
//     const storeName = store?.StoreName || String(b.storeId);
//     const pcs = asNum(product?.PcsinBox) || 1;
//     const boxInCarton = pack(product?.BoxinCarton);

//     // NewStockFlow formula: always subtract replacement (productFrom / totalBoxesTo)
//     const openingBalance =
//       (b.openingQty || 0) +
//       (b.purchaseThroughStart || 0) +
//       (b.rcThroughStart || 0) +
//       (b.tinThroughStart || 0) +
//       (b.sretThroughStart || 0) -
//       (b.saleThroughStart || 0) -
//       (b.dcThroughStart || 0) -
//       (b.toutThroughStart || 0) -
//       (b.replThroughStart || 0) -
//       (b.pretThroughStart || 0) +
//       (b.adjAddThroughStart || 0) -
//       (b.adjLessThroughStart || 0);

//     const rc = b.rcPeriod || 0;
//     const purchased = b.purchasePeriod || 0;
//     const sold = b.salePeriod || 0;
//     const dc = b.dcPeriod || 0;
//     const saleReturn = b.sretPeriod || 0;
//     const purchaseReturn = b.pretPeriod || 0;
//     const adjustIn = b.adjAddPeriod || 0;
//     const adjustOut = b.adjLessPeriod || 0;
//     const transferOut = b.toutPeriod || 0;
//     const transferIn = b.tinPeriod || 0;
//     const replacement = b.replPeriod || 0;

//     const closingBalance =
//       openingBalance +
//       rc +
//       transferIn +
//       saleReturn -
//       dc -
//       sold -
//       transferOut -
//       replacement -
//       purchaseReturn +
//       adjustIn -
//       adjustOut;

//     const tpSale = asNum(product?.TPSale);
//     const retailPrice = asNum(product?.RetailPrice);
//     const closingValue = Number.isFinite(tpSale * closingBalance)
//       ? Number((tpSale * closingBalance).toFixed(2))
//       : 0;
//     const closingValueWithGst = Number.isFinite(
//       (retailPrice / 100) * 18 * closingBalance + tpSale * closingBalance,
//     )
//       ? Number(
//           (
//             (retailPrice / 100) * 18 * closingBalance +
//             tpSale * closingBalance
//           ).toFixed(2),
//         )
//       : 0;

//     const openingBoxes = round2(openingBalance);
//     const openingCarton = round2(openingBalance / boxInCarton);
//     const openingUnit = round2(openingBalance * pcs);
//     const purchasedBoxes = round2(purchased);
//     const purchasedCarton = round2(purchased / boxInCarton);
//     const purchasedUnit = round2(pcs * purchased);
//     const rcBoxes = round2(rc);
//     const rcCarton = round2(rc / boxInCarton);
//     const rcUnit = round2(pcs * rc);
//     const saleBoxes = round2(sold);
//     const saleCarton = round2(sold / boxInCarton);
//     const saleUnit = round2(pcs * sold);
//     const dcBoxes = round2(dc);
//     const dcCarton = round2(dc / boxInCarton);
//     const dcUnit = round2(pcs * dc);
//     const salesReturnBoxes = round2(saleReturn);
//     const salesReturnCarton = round2(saleReturn / boxInCarton);
//     const salesReturnUnit = round2(pcs * saleReturn);
//     const purchaseReturnBoxes = round2(purchaseReturn);
//     const purchaseReturnCarton = round2(purchaseReturn / boxInCarton);
//     const purchaseReturnUnit = round2(pcs * purchaseReturn);
//     const adjAddBoxes = round2(adjustIn);
//     const adjAddCarton = round2(adjustIn / boxInCarton);
//     const adjAddUnit = round2(pcs * adjustIn);
//     const adjLessBoxes = round2(adjustOut);
//     const adjLessCarton = round2(adjustOut / boxInCarton);
//     const adjLessUnit = round2(pcs * adjustOut);
//     const transferOutBoxes = round2(transferOut);
//     const transferOutCarton = round2(transferOut / boxInCarton);
//     const transferOutUnit = round2(pcs * transferOut);
//     const transferInBoxes = round2(transferIn);
//     const transferInCarton = round2(transferIn / boxInCarton);
//     const transferInUnit = round2(pcs * transferIn);
//     const replacementBoxes = round2(replacement);
//     const replacementCarton = round2(replacement / boxInCarton);
//     const replacementUnit = round2(pcs * replacement);
//     const totalPurchaseBoxes = round2(purchased + rc);
//     const totalPurchaseCarton = round2(purchased / boxInCarton + rc / boxInCarton);
//     const totalPurchaseUnit = round2(pcs * purchased + pcs * rc);
//     const remainingBoxes = round2(closingBalance);
//     const remainingCarton = round2(closingBalance / boxInCarton);
//     const remainingUnit = round2(closingBalance * pcs);
//     const skuCode =
//       product?.salesFlowRef || product?.code || product?.mastercode || "";

//     rows.push({
//       id: `${b.storeId}_${b.productId}`,
//       index: 0,
//       storeId: b.storeId,
//       storeName,
//       Department: storeName,
//       productId: b.productId,
//       productName: product.ProductName,
//       skuName: product.ProductName,
//       SkuCode: skuCode,
//       skuCode,
//       boxInCarton: product?.BoxinCarton,
//       PcsinBox: product?.PcsinBox,

//       openingBalance: openingBoxes,
//       totalRCBox: rcBoxes,
//       purchasedBoxes,
//       purchasedCarton,
//       purchasedUnits: purchasedUnit,
//       purchasedUnit,
//       totalDCBox: dcBoxes,
//       totalReturnBox: salesReturnBoxes,
//       totalPurchaseReturnBox: purchaseReturnBoxes,
//       totalAdjustmentAddBox: adjAddBoxes,
//       totalAdjustmentLessBox: adjLessBoxes,
//       closingBalance: remainingBoxes,

//       TotalopenigQty: openingBoxes,
//       TotalopenigCarton: openingCarton,
//       TotalopenigUnit: openingUnit,
//       openingBoxes,
//       openingCarton,
//       openingUnit,

//       remainingBoxes,
//       remainingCartons: remainingCarton,
//       remainingCarton,
//       remainingUnits: remainingUnit,
//       remainingUnit,
//       remainingBoxesValue: closingValue,
//       remainingBoxesValueWithGst: closingValueWithGst,
//       remainingValue: closingValue,
//       remainingValueWithGst: closingValueWithGst,

//       totalRCCarton: rcCarton,
//       totalRCUnit: rcUnit,
//       rcBoxes,
//       rcCarton,
//       rcUnit,
//       totalDCCarton: dcCarton,
//       totalDCUnits: dcUnit,
//       dcBoxes,
//       dcCarton,
//       dcUnit,
//       totalReturnCarton: salesReturnCarton,
//       totalReturnUnit: salesReturnUnit,
//       salesReturnBoxes,
//       salesReturnCarton,
//       salesReturnUnit,
//       totalPurchaseReturnCarton: purchaseReturnCarton,
//       totalPurchaseReturnUnit: purchaseReturnUnit,
//       purchaseReturnBoxes,
//       purchaseReturnCarton,
//       purchaseReturnUnit,
//       adjustInCarton: adjAddCarton,
//       adjustInUnit: adjAddUnit,
//       adjustOutCarton: adjLessCarton,
//       adjustOutUnit: adjLessUnit,
//       adjAddBoxes,
//       adjAddCarton,
//       adjAddUnit,
//       adjLessBoxes,
//       adjLessCarton,
//       adjLessUnit,
//       closingCarton: remainingCarton,
//       closingUnit: remainingUnit,

//       totalPurchaseBoxes,
//       totalPurchaseCarton,
//       totalPurchaseUnit,
//       transferInBoxes,
//       transferInCarton,
//       transferInUnit,
//       saleBoxes,
//       saleCarton,
//       saleUnit,
//       replacementBoxes,
//       replacementCarton,
//       replacementUnit,
//       transferOutBoxes,
//       transferOutCarton,
//       transferOutUnit,
//     });
//   }

//   rows.sort((a, b) => {
//     const s = String(a.storeName).localeCompare(String(b.storeName));
//     if (s !== 0) return s;
//     return String(a.productName).localeCompare(String(b.productName));
//   });
//   rows.forEach((row, index) => {
//     row.index = index + 1;
//   });

//   return {
//     rows,
//     totals: sumStockFlowTotals(rows),
//     meta: {
//       fyStart,
//       openingBookStart: preFrom,
//       dayBeforeStart,
//       throughStartFrom,
//       throughStartTo,
//       rcOpenFrom,
//       purchaseOpenTo,
//       periodFrom,
//       periodTo,
//       storeCount: storeIdSet.size,
//       rcGroups: (buckets.rc || []).length,
//       purchaseGroups: (buckets.purchase || []).length,
//       salesGroups: (buckets.sales || []).length,
//       dcGroups: (buckets.dc || []).length,
//       salesReturnGroups: (buckets.salesReturn || []).length,
//       purchaseReturnGroups: (buckets.purchaseReturn || []).length,
//       adjustmentGroups: (buckets.adjustment || []).length,
//       transferOutGroups: (buckets.transferOut || []).length,
//       transferInGroups: (buckets.transferIn || []).length,
//       replacementGroups: (buckets.replacement || []).length,
//       replacementMode: buckets.replacementMode || "freshOut",
//       skipSales,
//       skipDc,
//       formula:
//         "Opening uses purchase before 2026-09-15 and RC from 2026-09-15. Remaining adds RC, not purchase. Opening + RC + TransferIn + SaleReturn - DC - Sale - TransferOut - Replacement - PurchaseReturn + AdjustIn - AdjustOut = Closing.",
//       ms: Date.now() - t0,
//       products: rows.length,
//       counts: {
//         rows: rows.length,
//         stores: storeIdSet.size,
//       },
//       period: { from: periodFrom, to: periodTo },
//     },
//   };
// };

import { AppError } from "../../../../errors/AppError.js";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { addDays, fyJuly1FromDay } from "../../../../utils/date.js";
import { asNum, round2 } from "../../../../utils/number.js";
import { idOf } from "../../../../utils/objectId.js";
import { storeHasLocation } from "../../../../utils/storeLocations.js";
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

/** Calendar-safe FY start / day-before (avoid local/UTC Date shift). */
const fyStartFromDate = (dateStr) => {
  const day = String(dateStr || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return fyJuly1FromDay(day);
};

const dayBefore = (dateStr) => {
  const day = String(dateStr || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return addDays(day, -1);
};

const rowKey = (storeId, productId) =>
  `${String(storeId || "")}::${String(productId || "")}`;

const emptyBucket = (storeId, productId) => ({
  storeId: String(storeId || ""),
  productId: String(productId || ""),
  openingQty: 0,
  rcThroughStart: 0,
  rcPeriod: 0,
  purchaseThroughStart: 0,
  purchasePeriod: 0,
  saleThroughStart: 0,
  salePeriod: 0,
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
  toutThroughStart: 0,
  toutPeriod: 0,
  tinThroughStart: 0,
  tinPeriod: 0,
  replThroughStart: 0,
  replPeriod: 0,
});

/** Stock-in switched from Purchase Invoice → RC on this date (New Stock Flow). */
const RC_STOCK_IN_CUTOVER = "2026-09-15";
const PURCHASE_OPEN_LAST_DAY = "2026-09-14";

/**
 * Stock Flow — store × product grain (aligned with NewStockFlowReportController).
 * Opening stock-in: Purchase before 2026-09-15, RC from 2026-09-15 onward.
 * Period Remaining: RC (not purchase). Purchase Box is period display only.
 * Formula (NewStockFlow): Opening + RC + TransferIn + SaleReturn − DC − Sale
 *   − TransferOut − Replacement(productFrom/totalBoxesTo) − PurchaseReturn
 *   + AdjustIn − AdjustOut = Closing
 *
 * Location (optional): when `locationId` is sent the report is location + store
 * wise (store must belong to the location, Internal Transfers are also counted
 * as Transfer In at the destination). When `locationId` is NOT sent the report
 * behaves exactly as before (store wise only).
 */
export const stockFlowReportService = async (filters) => {
  const t0 = Date.now();
  const {
    startDate,
    endDate,
    storeIds: requestedStoreIds = [],
    locationId = "",
    damage = "Fresh",
  } = filters || {};
  console.log("locationId44444---->", locationId)
  const locationKey = String(locationId || "").trim();
  const hasLocation = Boolean(locationKey);
  let storeIds = requestedStoreIds;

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

  // Location + Store must both match: keep only requested stores that include the location.
  // (Runs only when locationId is sent — old callers are not affected.)
  if (hasLocation) {
    if (!Array.isArray(requestedStoreIds) || !requestedStoreIds.length) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.departmentRequired || "Store is required",
      );
    }

    const matchedStoreIds = await repo.findStoreIdsForLocation(
      locationKey,
      requestedStoreIds,
    );
    storeIds = matchedStoreIds.length
      ? matchedStoreIds.map(String)
      : (await repo.findStoresByIds(requestedStoreIds))
        .filter((store) => storeHasLocation(store, locationKey))
        .map((store) => String(store._id));

    if (!storeIds.length) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.storeLocationMismatch ||
        "Selected stores do not belong to the selected location",
      );
    }
  }

  const dayBeforeStart = dayBefore(startDate);

  const openingDoc = await repo.findOpeningForStart(startDate);
  const preFrom = openingDoc?.DateStart || fyStart;
  const openingLines = Array.isArray(openingDoc?.InvoetoryData)
    ? openingDoc.InvoetoryData
    : [];

  const periodFrom = startDate;
  const periodTo = endDate;
  const rangeEnd = endDate;
  const throughStartFrom = preFrom;
  const throughStartTo =
    dayBeforeStart && dayBeforeStart >= String(preFrom) ? dayBeforeStart : null;

  // Before 15 Sep 2026 stock-in is purchase invoice; from that date it is RC.
  const purchaseOpenTo =
    throughStartTo && throughStartTo < PURCHASE_OPEN_LAST_DAY
      ? throughStartTo
      : throughStartTo
        ? PURCHASE_OPEN_LAST_DAY
        : null;
  const rcOpenFrom =
    throughStartFrom > RC_STOCK_IN_CUTOVER
      ? throughStartFrom
      : RC_STOCK_IN_CUTOVER;

  // Resolve stores first so we can skip unused Sale/DC scans (non-PCL speed).
  const [products, stores] = await Promise.all([
    repo.findProducts(),
    repo.findStoresByIds(storeIds),
  ]);
  const productMap = new Map(products.map((p) => [String(p._id), p]));
  const storeMap = new Map(stores.map((s) => [String(s._id), s]));

  // PCL (StockWithoutTax) sells via DC; company/non-PCL via Sales Invoice.
  // When the selection is uniform, skip the unused heavy aggregate.
  const storeFlags = stores.map((s) => Boolean(s.StockWithoutTax));
  const allPcl = storeFlags.length > 0 && storeFlags.every(Boolean);
  const allNonPcl = storeFlags.length > 0 && storeFlags.every((f) => !f);
  const skipSales = allPcl;
  const skipDc = allNonPcl;

  const buckets = await repo.loadBuckets({
    storeIds,
    // Location filter only when locationId is sent; [] = no location filter (old behaviour).
    locationIds: hasLocation ? [locationKey] : [],
    preFrom,
    rangeEnd,
    throughStartFrom,
    throughStartTo,
    periodFrom,
    periodTo,
    damage,
    rcOpenFrom,
    purchaseOpenTo,
    skipSales,
    skipDc,
    // Internal Transfer has no InventoryTransferIn doc — count it at the destination.
    // Only in location mode so old (store-wise) numbers stay untouched.
    includeInternalIn: hasLocation,
  });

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

  // Always list every SKU for selected store(s) — even with no opening / movement.
  for (const sid of storeIds) {
    for (const product of products) {
      ensure(sid, product._id);
    }
  }

  for (const line of openingLines) {
    const productId = idOf(line?.product) || String(line?.product || "");
    const sid = idOf(line?.Store) || String(line?.Store || "");
    if (!productId || !sid) continue;
    if (storeIds.length && !storeIds.includes(sid)) continue;
    // Location mode: opening line must match selected location when present on the line
    if (hasLocation) {
      const lineLocation =
        idOf(line?.Location) || String(line?.Location || "");
      if (lineLocation && lineLocation !== locationKey) continue;
    }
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
    b.purchaseThroughStart += q(row.throughStart);
    b.purchasePeriod += q(row.period);
  }

  for (const row of buckets.sales || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.saleThroughStart += q(row.throughStart);
    b.salePeriod += q(row.period);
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

  for (const row of buckets.transferOut || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.toutThroughStart += q(row.throughStart);
    b.toutPeriod += q(row.period);
  }

  for (const row of buckets.transferIn || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.tinThroughStart += q(row.throughStart);
    b.tinPeriod += q(row.period);
  }

  // Internal Transfer In (from InventoryTransferOut, destination side).
  // Empty unless includeInternalIn is true (location mode).
  for (const row of buckets.transferInInternal || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.tinThroughStart += q(row.throughStart);
    b.tinPeriod += q(row.period);
  }

  for (const row of buckets.replacement || []) {
    const sid = row._id?.storeId;
    const pid = row._id?.productId;
    if (sid) storeIdSet.add(String(sid));
    const b = ensure(sid, pid);
    if (!b) continue;
    b.replThroughStart += q(row.throughStart);
    b.replPeriod += q(row.period);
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

    // NewStockFlow formula: always subtract replacement (productFrom / totalBoxesTo)
    const openingBalance =
      (b.openingQty || 0) +
      (b.purchaseThroughStart || 0) +
      (b.rcThroughStart || 0) +
      (b.tinThroughStart || 0) +
      (b.sretThroughStart || 0) -
      (b.saleThroughStart || 0) -
      (b.dcThroughStart || 0) -
      (b.toutThroughStart || 0) -
      (b.replThroughStart || 0) -
      (b.pretThroughStart || 0) +
      (b.adjAddThroughStart || 0) -
      (b.adjLessThroughStart || 0);

    const rc = b.rcPeriod || 0;
    const purchased = b.purchasePeriod || 0;
    const sold = b.salePeriod || 0;
    const dc = b.dcPeriod || 0;
    const saleReturn = b.sretPeriod || 0;
    const purchaseReturn = b.pretPeriod || 0;
    const adjustIn = b.adjAddPeriod || 0;
    const adjustOut = b.adjLessPeriod || 0;
    const transferOut = b.toutPeriod || 0;
    const transferIn = b.tinPeriod || 0;
    const replacement = b.replPeriod || 0;

    const closingBalance =
      openingBalance +
      rc +
      transferIn +
      saleReturn -
      dc -
      sold -
      transferOut -
      replacement -
      purchaseReturn +
      adjustIn -
      adjustOut;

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
    const saleBoxes = round2(sold);
    const saleCarton = round2(sold / boxInCarton);
    const saleUnit = round2(pcs * sold);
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
    const transferOutBoxes = round2(transferOut);
    const transferOutCarton = round2(transferOut / boxInCarton);
    const transferOutUnit = round2(pcs * transferOut);
    const transferInBoxes = round2(transferIn);
    const transferInCarton = round2(transferIn / boxInCarton);
    const transferInUnit = round2(pcs * transferIn);
    const replacementBoxes = round2(replacement);
    const replacementCarton = round2(replacement / boxInCarton);
    const replacementUnit = round2(pcs * replacement);
    const totalPurchaseBoxes = round2(purchased + rc);
    const totalPurchaseCarton = round2(purchased / boxInCarton + rc / boxInCarton);
    const totalPurchaseUnit = round2(pcs * purchased + pcs * rc);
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

      totalPurchaseBoxes,
      totalPurchaseCarton,
      totalPurchaseUnit,
      transferInBoxes,
      transferInCarton,
      transferInUnit,
      saleBoxes,
      saleCarton,
      saleUnit,
      replacementBoxes,
      replacementCarton,
      replacementUnit,
      transferOutBoxes,
      transferOutCarton,
      transferOutUnit,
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
      openingBookStart: preFrom,
      dayBeforeStart,
      throughStartFrom,
      throughStartTo,
      rcOpenFrom,
      purchaseOpenTo,
      periodFrom,
      periodTo,
      storeCount: storeIdSet.size,
      rcGroups: (buckets.rc || []).length,
      purchaseGroups: (buckets.purchase || []).length,
      salesGroups: (buckets.sales || []).length,
      dcGroups: (buckets.dc || []).length,
      salesReturnGroups: (buckets.salesReturn || []).length,
      purchaseReturnGroups: (buckets.purchaseReturn || []).length,
      adjustmentGroups: (buckets.adjustment || []).length,
      transferOutGroups: (buckets.transferOut || []).length,
      transferInGroups: (buckets.transferIn || []).length,
      replacementGroups: (buckets.replacement || []).length,
      replacementMode: buckets.replacementMode || "freshOut",
      skipSales,
      skipDc,
      // Added only in location mode so the old response stays identical.
      ...(hasLocation
        ? {
          locationId: locationKey,
          includeInternalIn: true,
          internalTransferInGroups: (buckets.transferInInternal || []).length,
        }
        : {}),
      formula:
        "Opening uses purchase before 2026-09-15 and RC from 2026-09-15. Remaining adds RC, not purchase. Opening + RC + TransferIn + SaleReturn - DC - Sale - TransferOut - Replacement - PurchaseReturn + AdjustIn - AdjustOut = Closing.",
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