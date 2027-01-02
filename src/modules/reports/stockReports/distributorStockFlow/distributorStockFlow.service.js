// import { AppError } from "../../../../errors/AppError.js";
// import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
// import { labels } from "../../../../labels/index.js";
// import { addDays, fyJuly1FromDay } from "../../../../utils/date.js";
// import { asNum, round2 } from "../../../../utils/number.js";
// import { idOf } from "../../../../utils/objectId.js";
// import { storeHasLocation } from "../../../../utils/storeLocations.js";
// import { StockFlowRepository as repo } from "../stockFlow/stockFlow.repository.js";

// const MAX_LINE_QTY = 1e9;
// const RC_STOCK_IN_CUTOVER = "2026-09-15";
// const PURCHASE_OPEN_LAST_DAY = "2026-09-14";
// export const DISTRIBUTOR_STOCK_FLOW_MIN_DATE = "2026-07-01";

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
// });

// /**
//  * Distributor Stock Flow — store/department wise.
//  * Opening + RC + TransferIn + SaleReturn − DC − TransferOut − PurchaseReturn
//  * + AdjustIn − AdjustOut = Closing (no Sale / Replacement).
//  */
// export const distributorStockFlowReportService = async (filters = {}) => {
//   const t0 = Date.now();
//   const {
//     startDate,
//     endDate,
//     storeIds: requestedStoreIds = [],
//     locationId = "",
//     damage = "Fresh",
//   } = filters;
//   const locationKey = String(locationId || "").trim();

//   if (!startDate || !endDate) {
//     throw new AppError(
//       HTTP_STATUS.BAD_REQUEST,
//       labels.stockFlowDatesRequired || "startDate and endDate are required",
//     );
//   }
//   if (!locationKey) {
//     throw new AppError(
//       HTTP_STATUS.BAD_REQUEST,
//       labels.locationRequired || "Location is required",
//     );
//   }
//   if (!Array.isArray(requestedStoreIds) || !requestedStoreIds.length) {
//     throw new AppError(
//       HTTP_STATUS.BAD_REQUEST,
//       labels.departmentRequired || "Store is required",
//     );
//   }
//   if (startDate < DISTRIBUTOR_STOCK_FLOW_MIN_DATE) {
//     throw new AppError(
//       HTTP_STATUS.BAD_REQUEST,
//       `Dates before ${DISTRIBUTOR_STOCK_FLOW_MIN_DATE} are not allowed`,
//     );
//   }
//   if (endDate < DISTRIBUTOR_STOCK_FLOW_MIN_DATE) {
//     throw new AppError(
//       HTTP_STATUS.BAD_REQUEST,
//       `Dates before ${DISTRIBUTOR_STOCK_FLOW_MIN_DATE} are not allowed`,
//     );
//   }

//   // Location + Store must both match: keep only requested stores that include the location.
//   const matchedStoreIds = await repo.findStoreIdsForLocation(
//     locationKey,
//     requestedStoreIds,
//   );
//   const storeIds = matchedStoreIds.length
//     ? matchedStoreIds
//     : (
//       await repo.findStoresByIds(requestedStoreIds)
//     )
//       .filter((store) => storeHasLocation(store, locationKey))
//       .map((store) => String(store._id));

//   if (!storeIds.length) {
//     throw new AppError(
//       HTTP_STATUS.BAD_REQUEST,
//       labels.storeLocationMismatch ||
//       "Selected stores do not belong to the selected location",
//     );
//   }

//   const locationIds = [locationKey];
//   const fyStart = fyStartFromDate(startDate);
//   if (!fyStart) {
//     throw new AppError(
//       HTTP_STATUS.BAD_REQUEST,
//       labels.stockFlowInvalidStartDate || "Invalid startDate",
//     );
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

//   const [products, stores] = await Promise.all([
//     repo.findProducts(),
//     repo.findStoresByIds(storeIds),
//   ]);
//   const productMap = new Map(products.map((p) => [String(p._id), p]));
//   const storeMap = new Map(stores.map((s) => [String(s._id), s]));

//   const buckets = await repo.loadBuckets({
//     storeIds,
//     locationIds,
//     preFrom,
//     rangeEnd,
//     throughStartFrom,
//     throughStartTo,
//     periodFrom,
//     periodTo,
//     damage,
//     rcOpenFrom,
//     purchaseOpenTo,
//     skipSales: true,
//     skipDc: false,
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
//     const lineLocation = idOf(line?.Location) || String(line?.Location || "");
//     if (!productId || !sid) continue;
//     if (storeIds.length && !storeIds.includes(sid)) continue;
//     // Opening line must match selected location when present on the line
//     if (lineLocation && lineLocation !== locationKey) continue;
//     storeIdSet.add(sid);
//     const b = ensure(sid, productId);
//     if (b) b.openingQty += q(line.opneingQty);
//   }

//   const applyPeriod = (rows, mapFn) => {
//     for (const row of rows || []) {
//       const sid = row._id?.storeId;
//       const pid = row._id?.productId;
//       if (sid) storeIdSet.add(String(sid));
//       const b = ensure(sid, pid);
//       if (!b) continue;
//       mapFn(b, row);
//     }
//   };

//   applyPeriod(buckets.rc, (b, row) => {
//     b.rcThroughStart += q(row.throughStart);
//     b.rcPeriod += q(row.period);
//   });
//   applyPeriod(buckets.purchase, (b, row) => {
//     b.purchaseThroughStart += q(row.throughStart);
//     b.purchasePeriod += q(row.period);
//   });
//   applyPeriod(buckets.dc, (b, row) => {
//     b.dcThroughStart += q(row.throughStart);
//     b.dcPeriod += q(row.period);
//   });
//   applyPeriod(buckets.salesReturn, (b, row) => {
//     b.sretThroughStart += q(row.throughStart);
//     b.sretPeriod += q(row.period);
//   });
//   applyPeriod(buckets.purchaseReturn, (b, row) => {
//     b.pretThroughStart += q(row.throughStart);
//     b.pretPeriod += q(row.period);
//   });
//   applyPeriod(buckets.adjustment, (b, row) => {
//     b.adjLessThroughStart += q(row.throughStartLess);
//     b.adjAddThroughStart += q(row.throughStartAdd);
//     b.adjLessPeriod += q(row.periodLess);
//     b.adjAddPeriod += q(row.periodAdd);
//   });
//   applyPeriod(buckets.transferOut, (b, row) => {
//     b.toutThroughStart += q(row.throughStart);
//     b.toutPeriod += q(row.period);
//   });
//   applyPeriod(buckets.transferIn, (b, row) => {
//     b.tinThroughStart += q(row.throughStart);
//     b.tinPeriod += q(row.period);
//   });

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

//     const openingBalance =
//       (b.openingQty || 0) +
//       (b.purchaseThroughStart || 0) +
//       (b.rcThroughStart || 0) +
//       (b.tinThroughStart || 0) +
//       (b.sretThroughStart || 0) -
//       (b.dcThroughStart || 0) -
//       (b.toutThroughStart || 0) -
//       (b.pretThroughStart || 0) +
//       (b.adjAddThroughStart || 0) -
//       (b.adjLessThroughStart || 0);

//     const rc = b.rcPeriod || 0;
//     const dc = b.dcPeriod || 0;
//     const saleReturn = b.sretPeriod || 0;
//     const purchaseReturn = b.pretPeriod || 0;
//     const adjustIn = b.adjAddPeriod || 0;
//     const adjustOut = b.adjLessPeriod || 0;
//     const transferOut = b.toutPeriod || 0;
//     const transferIn = b.tinPeriod || 0;

//     const closingBalance =
//       openingBalance +
//       rc +
//       transferIn +
//       saleReturn -
//       dc -
//       transferOut -
//       purchaseReturn +
//       adjustIn -
//       adjustOut;

//     const tpSale = asNum(product?.TPSale);
//     const skuCode =
//       product?.salesFlowRef || product?.code || product?.mastercode || "";

//     rows.push({
//       id: `${b.storeId}_${b.productId}`,
//       storeId: b.storeId,
//       storeName,
//       Department: storeName,
//       productId: b.productId,
//       productName: product.ProductName,
//       SkuCode: skuCode,
//       boxInCarton: product?.BoxinCarton,
//       PcsinBox: product?.PcsinBox,
//       TPSale: tpSale,

//       openingBalance: round2(openingBalance),
//       totalRCBox: round2(rc),
//       totalInBoxes: round2(transferIn),
//       totalReturnBox: round2(saleReturn),
//       totalDCBox: round2(dc),
//       totalOutBoxes: round2(transferOut),
//       totalPurchaseReturnBox: round2(purchaseReturn),
//       totalAdjustmentAddBox: round2(adjustIn),
//       totalAdjustmentLessBox: round2(adjustOut),
//       closingBalance: round2(closingBalance),
//       remainingBoxes: round2(closingBalance),
//       SystemTotalBox: round2(closingBalance),

//       TotalopenigCarton: round2(openingBalance / boxInCarton),
//       totalRCCarton: round2(rc / boxInCarton),
//       totalInCarton: round2(transferIn / boxInCarton),
//       totalReturnCarton: round2(saleReturn / boxInCarton),
//       totalDCCarton: round2(dc / boxInCarton),
//       totalOutCarton: round2(transferOut / boxInCarton),
//       totalPurchaseReturnCarton: round2(purchaseReturn / boxInCarton),
//       adjustInCarton: round2(adjustIn / boxInCarton),
//       adjustOutCarton: round2(adjustOut / boxInCarton),
//       closingCarton: round2(closingBalance / boxInCarton),
//       remainingCartons: round2(closingBalance / boxInCarton),
//     });
//   }

//   rows.sort((a, b) => {
//     const s = String(a.storeName).localeCompare(String(b.storeName));
//     if (s !== 0) return s;
//     return String(a.productName).localeCompare(String(b.productName));
//   });

//   return {
//     rows,
//     meta: {
//       fyStart,
//       periodFrom,
//       periodTo,
//       storeCount: storeIdSet.size,
//       formula:
//         "Opening + RC + TransferIn + SaleReturn - DC - TransferOut - PurchaseReturn + AdjustIn - AdjustOut = Closing",
//       ms: Date.now() - t0,
//       products: rows.length,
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
import { StockFlowRepository as repo } from "../stockFlow/stockFlow.repository.js";

const MAX_LINE_QTY = 1e9;
const RC_STOCK_IN_CUTOVER = "2026-09-15";
const PURCHASE_OPEN_LAST_DAY = "2026-09-14";
export const DISTRIBUTOR_STOCK_FLOW_MIN_DATE = "2026-07-01";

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
});

/**
 * Distributor Stock Flow — store/department wise.
 * Opening + RC + TransferIn + SaleReturn − DC − TransferOut − PurchaseReturn
 * + AdjustIn − AdjustOut = Closing (no Sale / Replacement).
 *
 * TransferIn = InventoryTransferIn (External) + Internal Transfers counted at
 * the destination (StoreTo / LocationTo) from InventoryTransferOut.
 */
export const distributorStockFlowReportService = async (filters = {}) => {
  const t0 = Date.now();
  const {
    startDate,
    endDate,
    storeIds: requestedStoreIds = [],
    locationId = "",
    damage = "Fresh",
    productIds: requestedProductIds = [],
    remainingOnly = false,
  } = filters;
  const productIds = [
    ...new Set(
      (Array.isArray(requestedProductIds) ? requestedProductIds : [])
        .map((id) => {
          const text = String(id || "").trim();
          return /^[a-fA-F0-9]{24}$/.test(text) ? text.toLowerCase() : text;
        })
        .filter(Boolean),
    ),
  ];
  const scopedProducts = productIds.length > 0;
  const productIdSet = new Set(productIds);
  const locationKey = String(locationId || "").trim();

  if (!startDate || !endDate) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.stockFlowDatesRequired || "startDate and endDate are required",
    );
  }
  if (!locationKey) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.locationRequired || "Location is required",
    );
  }
  if (!Array.isArray(requestedStoreIds) || !requestedStoreIds.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.departmentRequired || "Store is required",
    );
  }
  if (startDate < DISTRIBUTOR_STOCK_FLOW_MIN_DATE) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Dates before ${DISTRIBUTOR_STOCK_FLOW_MIN_DATE} are not allowed`,
    );
  }
  if (endDate < DISTRIBUTOR_STOCK_FLOW_MIN_DATE) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Dates before ${DISTRIBUTOR_STOCK_FLOW_MIN_DATE} are not allowed`,
    );
  }

  // Location + Store must both match: keep only requested stores that include the location.
  const matchedStoreIds = await repo.findStoreIdsForLocation(
    locationKey,
    requestedStoreIds,
  );
  const storeIds = matchedStoreIds.length
    ? matchedStoreIds
    : (
      await repo.findStoresByIds(requestedStoreIds)
    )
      .filter((store) => storeHasLocation(store, locationKey))
      .map((store) => String(store._id));

  if (!storeIds.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.storeLocationMismatch ||
      "Selected stores do not belong to the selected location",
    );
  }

  const locationIds = [locationKey];
  const fyStart = fyStartFromDate(startDate);
  if (!fyStart) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.stockFlowInvalidStartDate || "Invalid startDate",
    );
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

  const [products, stores] = await Promise.all([
    repo.findProducts(scopedProducts ? productIds : undefined),
    repo.findStoresByIds(storeIds),
  ]);
  const productMap = new Map(products.map((p) => [String(p._id), p]));
  const storeMap = new Map(stores.map((s) => [String(s._id), s]));

  const buckets = await repo.loadBuckets({
    storeIds,
    locationIds,
    preFrom,
    rangeEnd,
    throughStartFrom,
    throughStartTo,
    periodFrom,
    periodTo,
    damage,
    rcOpenFrom,
    purchaseOpenTo,
    skipSales: true,
    skipDc: false,
    // Internal TI is auto-created on TO post; Transfer In reads InventoryTransferIn.
    // Counting Internal TO at StoreTo as well doubles Transfer In (e.g. 50 → 100).
    includeInternalIn: false,
    productIds: scopedProducts ? productIds : undefined,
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

  const assignedStoreIds = (product) => {
    const rows = Array.isArray(product?.Store) ? product.Store : [];
    return new Set(
      rows.map((id) => idOf(id) || String(id || "").trim()).filter(Boolean),
    );
  };

  for (const sid of storeIds) {
    if (scopedProducts) {
      for (const productId of productIds) ensure(sid, productId);
    } else {
      for (const product of products) {
        if (!assignedStoreIds(product).has(String(sid))) continue;
        ensure(sid, product._id);
      }
    }
  }

  for (const line of openingLines) {
    const rawProductId = idOf(line?.product) || String(line?.product || "");
    const productId =
      scopedProducts && /^[a-fA-F0-9]{24}$/.test(rawProductId)
        ? rawProductId.toLowerCase()
        : rawProductId;
    const sid = idOf(line?.Store) || String(line?.Store || "");
    const lineLocation = idOf(line?.Location) || String(line?.Location || "");
    if (!productId || !sid) continue;
    if (scopedProducts && !productIdSet.has(productId)) continue;
    if (storeIds.length && !storeIds.includes(sid)) continue;
    // Opening line must match selected location when present on the line
    if (lineLocation && lineLocation !== locationKey) continue;
    storeIdSet.add(sid);
    const b = ensure(sid, productId);
    if (b) b.openingQty += q(line.opneingQty);
  }

  const applyPeriod = (rows, mapFn) => {
    for (const row of rows || []) {
      const sid = row._id?.storeId;
      const pid = row._id?.productId;
      if (sid) storeIdSet.add(String(sid));
      const b = ensure(sid, pid);
      if (!b) continue;
      mapFn(b, row);
    }
  };

  applyPeriod(buckets.rc, (b, row) => {
    b.rcThroughStart += q(row.throughStart);
    b.rcPeriod += q(row.period);
  });
  applyPeriod(buckets.purchase, (b, row) => {
    b.purchaseThroughStart += q(row.throughStart);
    b.purchasePeriod += q(row.period);
  });
  applyPeriod(buckets.dc, (b, row) => {
    b.dcThroughStart += q(row.throughStart);
    b.dcPeriod += q(row.period);
  });
  applyPeriod(buckets.salesReturn, (b, row) => {
    b.sretThroughStart += q(row.throughStart);
    b.sretPeriod += q(row.period);
  });
  applyPeriod(buckets.purchaseReturn, (b, row) => {
    b.pretThroughStart += q(row.throughStart);
    b.pretPeriod += q(row.period);
  });
  applyPeriod(buckets.adjustment, (b, row) => {
    b.adjLessThroughStart += q(row.throughStartLess);
    b.adjAddThroughStart += q(row.throughStartAdd);
    b.adjLessPeriod += q(row.periodLess);
    b.adjAddPeriod += q(row.periodAdd);
  });
  applyPeriod(buckets.transferOut, (b, row) => {
    b.toutThroughStart += q(row.throughStart);
    b.toutPeriod += q(row.period);
  });
  applyPeriod(buckets.transferIn, (b, row) => {
    b.tinThroughStart += q(row.throughStart);
    b.tinPeriod += q(row.period);
  });
  // Internal Transfer In (from InventoryTransferOut, destination side)
  applyPeriod(buckets.transferInInternal, (b, row) => {
    b.tinThroughStart += q(row.throughStart);
    b.tinPeriod += q(row.period);
  });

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
      (b.purchaseThroughStart || 0) +
      (b.rcThroughStart || 0) +
      (b.tinThroughStart || 0) +
      (b.sretThroughStart || 0) -
      (b.dcThroughStart || 0) -
      (b.toutThroughStart || 0) -
      (b.pretThroughStart || 0) +
      (b.adjAddThroughStart || 0) -
      (b.adjLessThroughStart || 0);

    const rc = b.rcPeriod || 0;
    const dc = b.dcPeriod || 0;
    const saleReturn = b.sretPeriod || 0;
    const purchaseReturn = b.pretPeriod || 0;
    const adjustIn = b.adjAddPeriod || 0;
    const adjustOut = b.adjLessPeriod || 0;
    const transferOut = b.toutPeriod || 0;
    const transferIn = b.tinPeriod || 0;

    const closingBalance =
      openingBalance +
      rc +
      transferIn +
      saleReturn -
      dc -
      transferOut -
      purchaseReturn +
      adjustIn -
      adjustOut;

    if (remainingOnly) {
      rows.push({
        storeId: String(b.storeId),
        productId: String(b.productId),
        remainingBoxes: round2(closingBalance),
      });
      continue;
    }

    const tpSale = asNum(product?.TPSale);
    const skuCode =
      product?.salesFlowRef || product?.code || product?.mastercode || "";

    rows.push({
      id: `${b.storeId}_${b.productId}`,
      storeId: b.storeId,
      storeName,
      Department: storeName,
      productId: b.productId,
      productName: product.ProductName,
      SkuCode: skuCode,
      boxInCarton: product?.BoxinCarton,
      PcsinBox: product?.PcsinBox,
      TPSale: tpSale,

      openingBalance: round2(openingBalance),
      totalRCBox: round2(rc),
      totalInBoxes: round2(transferIn),
      totalReturnBox: round2(saleReturn),
      totalDCBox: round2(dc),
      totalOutBoxes: round2(transferOut),
      totalPurchaseReturnBox: round2(purchaseReturn),
      totalAdjustmentAddBox: round2(adjustIn),
      totalAdjustmentLessBox: round2(adjustOut),
      closingBalance: round2(closingBalance),
      remainingBoxes: round2(closingBalance),
      SystemTotalBox: round2(closingBalance),

      TotalopenigCarton: round2(openingBalance / boxInCarton),
      totalRCCarton: round2(rc / boxInCarton),
      totalInCarton: round2(transferIn / boxInCarton),
      totalReturnCarton: round2(saleReturn / boxInCarton),
      totalDCCarton: round2(dc / boxInCarton),
      totalOutCarton: round2(transferOut / boxInCarton),
      totalPurchaseReturnCarton: round2(purchaseReturn / boxInCarton),
      adjustInCarton: round2(adjustIn / boxInCarton),
      adjustOutCarton: round2(adjustOut / boxInCarton),
      closingCarton: round2(closingBalance / boxInCarton),
      remainingCartons: round2(closingBalance / boxInCarton),
    });
  }

  if (!remainingOnly) {
    rows.sort((a, b) => {
      const s = String(a.storeName).localeCompare(String(b.storeName));
      if (s !== 0) return s;
      return String(a.productName).localeCompare(String(b.productName));
    });
  }

  return {
    rows,
    meta: {
      fyStart,
      periodFrom,
      periodTo,
      storeCount: storeIdSet.size,
      formula:
        "Opening + RC + TransferIn + SaleReturn - DC - TransferOut - PurchaseReturn + AdjustIn - AdjustOut = Closing",
      ms: Date.now() - t0,
      products: rows.length,
    },
  };
};