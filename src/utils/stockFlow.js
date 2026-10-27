import { idOf, productIdOf, toObjectId } from "./objectId.js";
import { asNum, round2 } from "./number.js";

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

export const toDouble = (path) => ({
  $convert: { input: path, to: "double", onError: 0, onNull: 0 },
});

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
 * Prefer primary qty field; else totalBoxes / box / BOX (legacy lines).
 * DC → DeliveredBox; purchase return → box.
 */
export const lineQty = (arr, primary) => ({
  $let: {
    vars: {
      primary: {
        $convert: {
          input: `$${arr}.${primary}`,
          to: "double",
          onError: null,
          onNull: null,
        },
      },
      box: toDouble(`$${arr}.box`),
      boxAlt: toDouble(`$${arr}.BOX`),
      totalBoxes: toDouble(`$${arr}.totalBoxes`),
    },
    in: {
      $cond: [
        { $and: [{ $ne: ["$$primary", null] }, { $ne: ["$$primary", 0] }] },
        "$$primary",
        {
          $cond: [
            { $ne: ["$$primary", null] },
            "$$primary",
            {
              $cond: [
                { $gt: ["$$totalBoxes", 0] },
                "$$totalBoxes",
                { $add: ["$$box", "$$boxAlt"] },
              ],
            },
          ],
        },
      ],
    },
  },
});

/** Match → unwind → group by product. Returns [{ _id, qty }]. */
export const sumByProduct = (Model, { match, arr, qtyField }) => {
  if (!match) return Promise.resolve([]);
  return Model.collection
    .aggregate(
      [
        { $match: match },
        { $unwind: `$${arr}` },
        {
          $group: {
            _id: lineProductId(arr),
            qty: { $sum: lineQty(arr, qtyField) },
          },
        },
        { $match: { _id: { $nin: ["", null] } } },
      ],
      { allowDiskUse: true },
    )
    .toArray();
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

/** Fold loadAggregates() into old accumulate field names. */
export const foldStockFlowAggregates = (
  map,
  agg,
  { includeOpeningAdj = false } = {},
) => {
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
  applyStockFlowQty(map, agg.purchaseReturnBefore, "totalPurchaseReturnBoxBefore");
  applyStockFlowQty(map, agg.purchaseReturnCurrent, "totalPurchaseReturnBox");
  applyStockFlowQty(map, agg.transferInBefore, "TransferInBoxesBefore");
  applyStockFlowQty(map, agg.transferInCurrent, "totalInBoxes");
  applyStockFlowQty(map, agg.transferOutBefore, "TransferOutBoxesBefore");
  applyStockFlowQty(map, agg.transferOutCurrent, "totalOutBoxes");
  applyStockFlowQty(map, agg.replacementBefore, "totalBoxesToReplacementBefore");
  applyStockFlowQty(map, agg.replacementCurrent, "totalBoxesReplacementFrom");
  applyStockFlowAdj(map, agg.adjCurrent);
  if (includeOpeningAdj) applyStockFlowAdj(map, agg.adjBefore);
};

export const openingLinesForSite = (openingDoc, location, storeOrStores) => {
  const lines = openingDoc?.InvoetoryData || [];
  const loc = idStr(location);
  const stores = new Set(
    (Array.isArray(storeOrStores) ? storeOrStores : [storeOrStores])
      .map(idStr)
      .filter(Boolean),
  );
  return lines.filter((line) => {
    const lineLoc = idStr(line?.Location);
    const lineStore = idStr(line?.Store);
    const locOk = !loc || !lineLoc || lineLoc === loc;
    const storeOk = !stores.size || !lineStore || stores.has(lineStore);
    return locOk && storeOk;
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
 * Exact old StockFlowReportPopup final math → HRMS table row shape.
 * opening = yearOpening + main BEFORE + openingNet(window CURRENT)
 * period  = main CURRENT − window CURRENT
 * remaining = yearOpening + main BEFORE + main CURRENT ± adj(main CURRENT)
 */
export const buildStockFlowRows = (mainMap, openMap, productMap) => {
  const reportValue = (mainVal, openVal) => asNum(mainVal) - asNum(openVal);
  const rows = [];

  for (const item of mainMap.values()) {
    const productId = item.productId;
    const product = productMap.get(productId);
    const openingItem = openMap.get(productId);

    const openingNet = openingItem
      ? asNum(openingItem.purchasedBoxes) +
        asNum(openingItem.totalRCBox) +
        asNum(openingItem.totalInBoxes) +
        asNum(openingItem.totalReturnBox) -
        asNum(openingItem.totalPurchaseReturnBox) -
        asNum(openingItem.totalOutBoxes) -
        asNum(openingItem.totalBoxesReplacementFrom) -
        asNum(openingItem.totalDCBox) -
        asNum(openingItem.soldBoxes)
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

    const remainingBoxes =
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
      asNum(item.totalRCBox) +
      asNum(item.purchasedBoxes) +
      asNum(item.totalInBoxes) +
      asNum(item.totalReturnBox) -
      asNum(item.totalDCBox) -
      asNum(item.totalOutBoxes) -
      asNum(item.soldBoxes) -
      asNum(item.totalBoxesReplacementFrom) -
      asNum(item.totalPurchaseReturnBox) -
      asNum(item.totalAdjustmentLessBox) +
      asNum(item.totalAdjustmentAddBox);

    const boxInCarton = asNum(product?.BoxinCarton) || 1;
    const pcsInBox = asNum(product?.PcsinBox) || 1;
    const pcsForUnit = asNum(product?.PcsinBox) || 0;
    const tpSale = asNum(product?.TPSale);
    const retailPrice = asNum(product?.RetailPrice);
    const adjLess = asNum(item.totalAdjustmentLessBox);
    const adjAdd = asNum(item.totalAdjustmentAddBox);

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

export const sumStockFlowTotals = (rows) =>
  rows.reduce((acc, row) => {
    for (const key of Object.keys(row)) {
      if (typeof row[key] !== "number" || key === "index") continue;
      acc[key] = round2((acc[key] || 0) + row[key]);
    }
    return acc;
  }, {});
