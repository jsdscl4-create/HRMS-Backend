import { idOf, productIdOf, toObjectId } from "./objectId.js";
import { asNum, round2 } from "./number.js";
import { voucherAmountExpr } from "./voucherAmount.js";

export { productIdOf };

export const idStr = idOf;

/** ObjectId + string variants for legacy DB filters. */
export const idVariants = (value) => {
  const objectId = toObjectId(value);
  if (!objectId) return null;
  return [objectId, String(objectId)];
};

export const siteFilter = (
  location,
  storeOrStores,
  locationKey = "Location",
  storeKey = "Store",
) => {
  const locationIds = idVariants(location);
  const storeList = Array.isArray(storeOrStores)
    ? storeOrStores
    : [storeOrStores];
  const storeIds = storeList
    .flatMap((store) => idVariants(store) || [])
    .filter(Boolean);
  if (!locationIds || !storeIds.length) return null;
  return {
    [locationKey]: { $in: locationIds },
    [storeKey]: { $in: storeIds },
  };
};

/** before → [openingFrom, dateFrom) ; current → [dateFrom, dateTo] */
export const periodFilter = (
  dateField,
  dateFrom,
  dateTo,
  before,
  openingFrom,
) => {
  if (before) {
    const range = { $lt: dateFrom };
    if (openingFrom) range.$gte = openingFrom;
    return { [dateField]: range };
  }
  return { [dateField]: { $gte: dateFrom, $lte: dateTo } };
};

export const toDouble = (path) => voucherAmountExpr(path);

/** product | productId | productFrom on an unwound line array. */
export const lineProductId = (arr) => ({
  $convert: {
    input: {
      $ifNull: [
        `$${arr}.product`,
        { $ifNull: [`$${arr}.productId`, `$${arr}.productFrom`] },
      ],
    },
    to: "string",
    onError: "",
    onNull: "",
  },
});

/**
 * Qty on an unwound line — matches JS-ERP StockFlowReportControllar:
 * - strict (default): only the named field (e.g. DeliveredBox / totalBox)
 * - totalBoxElseBox: abs(totalBox)>0 ? totalBox : box  (sales/purchase returns)
 *
 * Do NOT fall back across unrelated fields — DC lines with DeliveredBox=0 but
 * totalBox>0 were over-counting remaining by 1260 vs old report.
 */
export const lineQty = (arr, primary, mode = "strict") => {
  if (mode === "totalBoxElseBox") {
    return {
      $let: {
        vars: {
          tb: toDouble(`$${arr}.totalBox`),
          b: toDouble(`$${arr}.box`),
        },
        in: {
          $cond: [{ $gt: [{ $abs: "$$tb" }, 0] }, "$$tb", "$$b"],
        },
      },
    };
  }
  return toDouble(`$${arr}.${primary}`);
};

/** Prefer primary line array when non-empty; else legacy alternate array. */
const lineArrayExpr = (arr, arrAlt) => {
  if (!arrAlt) return { $ifNull: [`$${arr}`, []] };
  return {
    $let: {
      vars: {
        primary: { $ifNull: [`$${arr}`, []] },
        alternate: { $ifNull: [`$${arrAlt}`, []] },
      },
      in: {
        $cond: [
          {
            $gt: [
              {
                $size: {
                  $cond: [{ $isArray: "$$primary" }, "$$primary", []],
                },
              },
              0,
            ],
          },
          "$$primary",
          "$$alternate",
        ],
      },
    },
  };
};

/**
 * Match → unwind → group by product. Returns [{ _id, qty }].
 * Optional arrAlt covers legacy docs (SalesReturnData vs SalesData).
 * Optional lineMatch filters unwound lines (e.g. Condition: Fresh).
 * qtyMode: "strict" | "totalBoxElseBox" (see lineQty).
 */
export const sumByProduct = (
  Model,
  { match, arr, arrAlt, qtyField, lineMatch, qtyMode = "strict" },
) => {
  if (!match) return Promise.resolve([]);
  const linePath = "__stockFlowLines";
  const pipeline = [
    { $match: match },
    { $addFields: { [linePath]: lineArrayExpr(arr, arrAlt) } },
    { $unwind: `$${linePath}` },
  ];

  if (lineMatch && typeof lineMatch === "object") {
    const remapped = {};
    for (const [key, value] of Object.entries(lineMatch)) {
      remapped[`${linePath}.${key}`] = value;
    }
    pipeline.push({ $match: remapped });
  }

  pipeline.push(
    {
      $group: {
        _id: lineProductId(linePath),
        qty: { $sum: lineQty(linePath, qtyField, qtyMode) },
      },
    },
    { $match: { _id: { $nin: ["", null] } } },
  );

  return Model.collection.aggregate(pipeline, { allowDiskUse: true }).toArray();
};

export const sumAdjByProduct = (Model, match) => {
  if (!match) return Promise.resolve([]);
  return Model.collection
    .aggregate(
      [
        { $match: match },
        { $unwind: "$AdjustmentData" },
        {
          $group: {
            _id: {
              $convert: {
                input: {
                  $ifNull: [
                    "$AdjustmentData.product",
                    {
                      $ifNull: [
                        "$AdjustmentData.productId",
                        "$AdjustmentData.productName",
                      ],
                    },
                  ],
                },
                to: "string",
                onError: "",
                onNull: "",
              },
            },
            lessBox: { $sum: toDouble("$AdjustmentData.lessBox") },
            addBox: { $sum: toDouble("$AdjustmentData.addBox") },
          },
        },
        { $match: { _id: { $nin: ["", null] } } },
      ],
      { allowDiskUse: true },
    )
    .toArray();
};

/** Old StockFlowReportPopup accumulate bucket. */
export const emptyStockFlowAcc = () => ({
  TotalopenigQty: 0,
  totalPurchaseBoxBefore: 0,
  TransferInBoxesBefore: 0,
  totalReturnBoxBefore: 0,
  totalDCBoxBefore: 0,
  totalDCBox: 0,
  totalRCBox: 0,
  totalPurchaseReturnBoxBefore: 0,
  TransferOutBoxesBefore: 0,
  totalRCBoxBefore: 0,
  totalBoxesToReplacementBefore: 0,
  purchasedBoxes: 0,
  soldBoxes: 0,
  totalReturnBox: 0,
  totalSaleBoxBefore: 0,
  totalInBoxes: 0,
  totalOutBoxes: 0,
  totalPurchaseReturnBox: 0,
  totalBoxesReplacementFrom: 0,
  totalAdjustmentLessBox: 0,
  totalAdjustmentAddBox: 0,
});

export const ensureStockFlowAcc = (map, productId) => {
  let row = map.get(productId);
  if (!row) {
    row = { productId, ...emptyStockFlowAcc() };
    map.set(productId, row);
  }
  return row;
};

export const applyStockFlowQty = (map, rows, field) => {
  for (const row of rows || []) {
    const id = String(row?._id || "").trim();
    if (!id) continue;
    ensureStockFlowAcc(map, id)[field] += asNum(row.qty);
  }
};

export const applyStockFlowAdj = (map, rows) => {
  for (const row of rows || []) {
    const id = String(row?._id || "").trim();
    if (!id) continue;
    const acc = ensureStockFlowAcc(map, id);
    acc.totalAdjustmentLessBox += asNum(row.lessBox);
    acc.totalAdjustmentAddBox += asNum(row.addBox);
  }
};

/**
 * Fold one old-style date bucket (pre/open/period) into accumulate fields.
 * mode "before" → *Before fields (pre-FY)
 * mode "current" → period/open movement fields + adj
 */
export const foldRangeAggregates = (map, agg, mode = "current") => {
  if (!agg) return;
  if (mode === "before") {
    applyStockFlowQty(map, agg.purchase, "totalPurchaseBoxBefore");
    applyStockFlowQty(map, agg.rc, "totalRCBoxBefore");
    applyStockFlowQty(map, agg.sale, "totalSaleBoxBefore");
    applyStockFlowQty(map, agg.dc, "totalDCBoxBefore");
    applyStockFlowQty(map, agg.salesReturn, "totalReturnBoxBefore");
    applyStockFlowQty(map, agg.purchaseReturn, "totalPurchaseReturnBoxBefore");
    applyStockFlowQty(map, agg.transferIn, "TransferInBoxesBefore");
    applyStockFlowQty(map, agg.transferOut, "TransferOutBoxesBefore");
    applyStockFlowQty(map, agg.replacement, "totalBoxesToReplacementBefore");
    return;
  }
  applyStockFlowQty(map, agg.purchase, "purchasedBoxes");
  applyStockFlowQty(map, agg.rc, "totalRCBox");
  applyStockFlowQty(map, agg.sale, "soldBoxes");
  applyStockFlowQty(map, agg.dc, "totalDCBox");
  applyStockFlowQty(map, agg.salesReturn, "totalReturnBox");
  applyStockFlowQty(map, agg.purchaseReturn, "totalPurchaseReturnBox");
  applyStockFlowQty(map, agg.transferIn, "totalInBoxes");
  applyStockFlowQty(map, agg.transferOut, "totalOutBoxes");
  applyStockFlowQty(map, agg.replacement, "totalBoxesReplacementFrom");
  applyStockFlowAdj(map, agg.adj);
};

/** @deprecated kept for any leftover callers — prefer foldRangeAggregates */
export const foldStockFlowAggregates = (map, agg, opts = {}) => {
  if (!agg) return;
  // Legacy shape from old loadAggregates(before/current)
  if (agg.purchaseCurrent || agg.purchaseBefore) {
    applyStockFlowQty(map, agg.purchaseBefore, "totalPurchaseBoxBefore");
    applyStockFlowQty(map, agg.purchaseCurrent, "purchasedBoxes");
    applyStockFlowQty(map, agg.rcBefore, "totalRCBoxBefore");
    applyStockFlowQty(map, agg.rcCurrent, "totalRCBox");
    applyStockFlowQty(map, agg.saleBefore, "totalSaleBoxBefore");
    applyStockFlowQty(map, agg.saleCurrent, "soldBoxes");
    applyStockFlowQty(map, agg.dcBefore, "totalDCBoxBefore");
    applyStockFlowQty(map, agg.dcCurrent, "totalDCBox");
    applyStockFlowQty(map, agg.returnBefore, "totalReturnBoxBefore");
    applyStockFlowQty(map, agg.returnCurrent, "totalReturnBox");
    applyStockFlowQty(
      map,
      agg.purchaseReturnBefore,
      "totalPurchaseReturnBoxBefore",
    );
    applyStockFlowQty(map, agg.purchaseReturnCurrent, "totalPurchaseReturnBox");
    applyStockFlowQty(map, agg.transferInBefore, "TransferInBoxesBefore");
    applyStockFlowQty(map, agg.transferInCurrent, "totalInBoxes");
    applyStockFlowQty(map, agg.transferOutBefore, "TransferOutBoxesBefore");
    applyStockFlowQty(map, agg.transferOutCurrent, "totalOutBoxes");
    applyStockFlowQty(
      map,
      agg.replacementBefore,
      "totalBoxesToReplacementBefore",
    );
    applyStockFlowQty(map, agg.replacementCurrent, "totalBoxesReplacementFrom");
    applyStockFlowAdj(map, agg.adjCurrent);
    if (opts.includeOpeningAdj) applyStockFlowAdj(map, agg.adjBefore);
    return;
  }
  foldRangeAggregates(map, agg, "current");
};

/** Old stock-flow: filter opening lines by Store only (no Location). */
export const openingLinesForSite = (openingDoc, _location, storeOrStores) => {
  const lines = openingDoc?.InvoetoryData || [];
  const stores = new Set(
    (Array.isArray(storeOrStores) ? storeOrStores : [storeOrStores])
      .map(idStr)
      .filter(Boolean),
  );
  if (!stores.size) return lines;
  return lines.filter((line) => {
    const lineStore = idStr(line?.Store);
    // Old: skip only when line.Store is set and not in selected stores
    if (!lineStore) return true;
    return stores.has(lineStore);
  });
};

export const collectMapIds = (...maps) => {
  const ids = new Set();
  for (const map of maps) {
    for (const id of map.keys()) if (id) ids.add(id);
  }
  return [...ids];
};

/**
 * Same math as JS-ERP StockFlowReportControllar:
 * opening  = YO + pre + openNet(open ± openAdj)
 * period   = main(open+period) − open   → display columns only
 * remaining = opening + period (± period adj) 
 *           = YO + pre + open + period  → equals next month opening
 */
export const buildStockFlowRows = (mainMap, openMap, productMap) => {
  const reportValue = (mainVal, openVal) => asNum(mainVal) - asNum(openVal);
  const rows = [];

  // Ensure every opening-window product appears even if main fold missed it
  for (const productId of openMap.keys()) {
    ensureStockFlowAcc(mainMap, productId);
  }

  for (const item of mainMap.values()) {
    const productId = item.productId;
    const product = productMap.get(productId);
    const openingItem = openMap.get(productId);

    // Stock as of day before report start (prior adj baked in — not shown as ADJ cols)
    const openingNet = openingItem
      ? asNum(openingItem.purchasedBoxes) +
        asNum(openingItem.totalRCBox) +
        asNum(openingItem.totalInBoxes) +
        asNum(openingItem.totalReturnBox) -
        asNum(openingItem.totalPurchaseReturnBox) -
        asNum(openingItem.totalOutBoxes) -
        asNum(openingItem.totalBoxesReplacementFrom) -
        asNum(openingItem.totalDCBox) -
        asNum(openingItem.soldBoxes) -
        asNum(openingItem.totalAdjustmentLessBox) +
        asNum(openingItem.totalAdjustmentAddBox)
      : 0;

    const openingBoxes =
      asNum(item.TotalopenigQty) +
      asNum(item.totalPurchaseBoxBefore) +
      asNum(item.totalRCBoxBefore) +
      asNum(item.TransferInBoxesBefore) +
      asNum(item.totalReturnBoxBefore) -
      asNum(item.totalPurchaseReturnBoxBefore) -
      asNum(item.TransferOutBoxesBefore) -
      asNum(item.totalBoxesToReplacementBefore) -
      asNum(item.totalDCBoxBefore) -
      asNum(item.totalSaleBoxBefore) +
      openingNet;

    const purchasedBoxes = reportValue(
      item.purchasedBoxes,
      openingItem?.purchasedBoxes,
    );
    const soldBoxes = reportValue(item.soldBoxes, openingItem?.soldBoxes);
    const totalRCBox = reportValue(item.totalRCBox, openingItem?.totalRCBox);
    const totalDCBox = reportValue(item.totalDCBox, openingItem?.totalDCBox);
    const totalInBoxes = reportValue(
      item.totalInBoxes,
      openingItem?.totalInBoxes,
    );
    const totalOutBoxes = reportValue(
      item.totalOutBoxes,
      openingItem?.totalOutBoxes,
    );
    const totalReturnBox = reportValue(
      item.totalReturnBox,
      openingItem?.totalReturnBox,
    );
    const totalPurchaseReturnBox = reportValue(
      item.totalPurchaseReturnBox,
      openingItem?.totalPurchaseReturnBox,
    );
    const totalBoxesReplacementFrom = reportValue(
      item.totalBoxesReplacementFrom,
      openingItem?.totalBoxesReplacementFrom,
    );
    // ADJ cols = this report range only (main FY→dateTo minus opening-window)
    const adjLess = reportValue(
      item.totalAdjustmentLessBox,
      openingItem?.totalAdjustmentLessBox,
    );
    const adjAdd = reportValue(
      item.totalAdjustmentAddBox,
      openingItem?.totalAdjustmentAddBox,
    );

    // Remaining = opening + this period only.
    // Guarantees month N remaining === month N+1 opening (same cut-off stock).
    const remainingBoxes =
      openingBoxes +
      purchasedBoxes +
      totalRCBox +
      totalInBoxes +
      totalReturnBox -
      totalPurchaseReturnBox -
      totalOutBoxes -
      totalBoxesReplacementFrom -
      totalDCBox -
      soldBoxes -
      adjLess +
      adjAdd;

    const boxInCarton = asNum(product?.BoxinCarton) || 1;
    const pcsInBox = asNum(product?.PcsinBox) || 1;
    const pcsForUnit = asNum(product?.PcsinBox) || 0;
    const tpSale = asNum(product?.TPSale);
    const retailPrice = asNum(product?.RetailPrice);

    const remainingValue = Number((tpSale * remainingBoxes).toFixed(2));
    const remainingValueWithGst = Number(
      (
        (retailPrice / 100) * 18 * remainingBoxes +
        tpSale * remainingBoxes
      ).toFixed(2),
    );

    rows.push({
      id: productId,
      skuName: product?.ProductName || "Unknown",
      skuCode:
        product?.salesFlowRef || product?.code || product?.mastercode || "",
      openingBoxes: round2(openingBoxes),
      openingCarton: round2(openingBoxes / boxInCarton),
      openingUnit: round2(openingBoxes * pcsInBox),
      purchasedBoxes: round2(purchasedBoxes),
      purchasedCarton: round2(purchasedBoxes / boxInCarton),
      purchasedUnit: round2(pcsForUnit * purchasedBoxes),
      rcBoxes: round2(totalRCBox),
      rcCarton: round2(totalRCBox / boxInCarton),
      rcUnit: round2(pcsForUnit * totalRCBox),
      totalPurchaseBoxes: round2(purchasedBoxes + totalRCBox),
      totalPurchaseCarton: round2(
        purchasedBoxes / boxInCarton + totalRCBox / boxInCarton,
      ),
      totalPurchaseUnit: round2(
        pcsForUnit * purchasedBoxes + pcsForUnit * totalRCBox,
      ),
      transferInBoxes: round2(totalInBoxes),
      transferInCarton: round2(totalInBoxes / boxInCarton),
      transferInUnit: round2(totalInBoxes * pcsForUnit),
      saleBoxes: round2(soldBoxes),
      saleCarton: round2(soldBoxes / boxInCarton),
      saleUnit: round2(pcsForUnit * soldBoxes),
      dcBoxes: round2(totalDCBox),
      dcCarton: round2(totalDCBox / boxInCarton),
      dcUnit: round2(pcsForUnit * totalDCBox),
      replacementBoxes: round2(totalBoxesReplacementFrom),
      replacementCarton: round2(totalBoxesReplacementFrom / boxInCarton),
      replacementUnit: round2(totalBoxesReplacementFrom * pcsForUnit),
      transferOutBoxes: round2(totalOutBoxes),
      transferOutCarton: round2(totalOutBoxes / boxInCarton),
      transferOutUnit: round2(totalOutBoxes * pcsForUnit),
      salesReturnBoxes: round2(totalReturnBox),
      salesReturnCarton: round2(totalReturnBox / boxInCarton),
      salesReturnUnit: round2(totalReturnBox * pcsForUnit),
      purchaseReturnBoxes: round2(totalPurchaseReturnBox),
      purchaseReturnCarton: round2(totalPurchaseReturnBox / boxInCarton),
      purchaseReturnUnit: round2(totalPurchaseReturnBox * pcsForUnit),
      adjLessBoxes: round2(adjLess),
      adjLessCarton: round2(adjLess / boxInCarton),
      adjLessUnit: round2(adjLess * pcsInBox),
      adjAddBoxes: round2(adjAdd),
      adjAddCarton: round2(adjAdd / boxInCarton),
      adjAddUnit: round2(adjAdd * pcsInBox),
      remainingBoxes: round2(remainingBoxes),
      remainingCarton: round2(remainingBoxes / boxInCarton),
      remainingUnit: round2(remainingBoxes * pcsInBox),
      remainingValue: Number.isFinite(remainingValue) ? remainingValue : 0,
      remainingValueWithGst: Number.isFinite(remainingValueWithGst)
        ? remainingValueWithGst
        : 0,
    });
  }

  return rows;
};

/** DC statuses that reduce Distributor / PCL stock-flow remaining. Stock is cut on Pending create. */
export const DC_STOCK_FLOW_STATUSES = [
  "Pending",
  "Invoiced",
  "Deliverd",
  "Delivered",
];

export const dcCountsInStockFlow = (status) =>
  DC_STOCK_FLOW_STATUSES.includes(String(status || "").trim());

export const sumStockFlowTotals = (rows) =>
  rows.reduce((acc, row) => {
    for (const key of Object.keys(row)) {
      if (typeof row[key] !== "number" || key === "index") continue;
      acc[key] = round2((acc[key] || 0) + row[key]);
    }
    return acc;
  }, {});
