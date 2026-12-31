import mongoose from "mongoose";
import { callGetDataByDateFrYearEnd } from "../../../reports/stockReports/shared/jsErpGetDataByDate.js";
import { primaryStoreLocationId } from "../../../../utils/storeLocations.js";
import { pickStoreId, toYmd } from "./yearEnd.dates.js";

import { resolveVoucherAmount } from "../../../../utils/voucherAmount.js";

const num = (value) => resolveVoucherAmount(value);

const productIdOf = (row) =>
  String(row?.product?._id ?? row?.product ?? row?.productFrom?._id ?? row?.productFrom ?? "")
    .trim();

const storeIdOf = (row) => {
  // TransferOut → StoreFrom only; TransferIn → StoreTo only (old Year End parity)
  if (num(row?.totalOutBoxes) || num(row?.TransferOutBoxesBefore)) {
    return pickStoreId(row?.StoreFrom?._id ?? row?.StoreFrom, row?.Store?._id ?? row?.Store);
  }
  if (num(row?.totalInBoxes) || num(row?.TransferInBoxesBefore)) {
    return pickStoreId(row?.StoreTo?._id ?? row?.StoreTo, row?.Store?._id ?? row?.Store);
  }
  return pickStoreId(
    row?.Store?._id ?? row?.Store,
    row?.store?._id ?? row?.store,
    row?.StoreFrom?._id ?? row?.StoreFrom,
    row?.StoreTo?._id ?? row?.StoreTo,
  );
};

const emptyBucket = (productId, storeId) => ({
  productId,
  storeId,
  TotalopenigQty: 0,
  totalPurchaseBoxBefore: 0,
  totalRCBoxBefore: 0,
  TransferInBoxesBefore: 0,
  totalReturnBoxBefore: 0,
  totalPurchaseReturnBoxBefore: 0,
  TransferOutBoxesBefore: 0,
  totalBoxesToReplacementBefore: 0,
  totalDCBoxBefore: 0,
  totalSaleBoxBefore: 0,
  totalRCBox: 0,
  totalDCBox: 0,
  purchasedBoxes: 0,
  totalInBoxes: 0,
  totalReturnBox: 0,
  totalOutBoxes: 0,
  soldBoxes: 0,
  totalBoxesReplacementFrom: 0,
  totalPurchaseReturnBox: 0,
  totalAdjustmentLessBox: 0,
  totalAdjustmentAddBox: 0,
});

const remainingOf = (item) =>
  num(item.TotalopenigQty) +
  num(item.totalPurchaseBoxBefore) +
  num(item.totalRCBoxBefore) +
  num(item.TransferInBoxesBefore) +
  num(item.totalReturnBoxBefore) -
  num(item.totalPurchaseReturnBoxBefore) -
  num(item.TransferOutBoxesBefore) -
  num(item.totalBoxesToReplacementBefore) -
  num(item.totalDCBoxBefore) -
  num(item.totalSaleBoxBefore) +
  num(item.totalRCBox) -
  num(item.totalDCBox) +
  num(item.purchasedBoxes) +
  num(item.totalInBoxes) +
  num(item.totalReturnBox) -
  num(item.totalOutBoxes) -
  num(item.soldBoxes) -
  num(item.totalBoxesReplacementFrom) -
  num(item.totalPurchaseReturnBox) -
  num(item.totalAdjustmentLessBox) +
  num(item.totalAdjustmentAddBox);

/**
 * Server-side remaining Fresh boxes per product×store for a financial year.
 * Uses JS-ERP FrYearEnd dump, then aggregates — FE never sees the dump.
 */
export const computeYearEndStockClosing = async ({
  startDate,
  endDate,
  productsById = new Map(),
  storesById = new Map(),
}) => {
  const from = toYmd(startDate) || String(startDate || "").trim().slice(0, 10);
  const to = toYmd(endDate) || String(endDate || "").trim().slice(0, 10);
  const dump = await callGetDataByDateFrYearEnd({
    startDate: from,
    endDate: to,
    status: "Post",
    damage: "Fresh",
  });
  const rows = Array.isArray(dump) ? dump : dump?.data || [];
  const merged = new Map();

  for (const row of rows) {
    const productId = productIdOf(row);
    const storeId = storeIdOf(row);
    if (!productId || !storeId || storeId === "0") continue;
    const key = `${productId}||${storeId}`;
    if (!merged.has(key)) merged.set(key, emptyBucket(productId, storeId));
    const current = merged.get(key);

    current.TotalopenigQty += num(row.opneingQty ?? row.TotalopenigQty);
    current.totalPurchaseBoxBefore += num(row.totalPurchaseBoxBefore);
    current.totalRCBoxBefore += num(row.totalRCBoxBefore);
    current.TransferInBoxesBefore += num(row.TransferInBoxesBefore);
    current.totalReturnBoxBefore += num(row.totalReturnBoxBefore);
    current.totalPurchaseReturnBoxBefore += num(row.totalPurchaseReturnBoxBefore);
    current.TransferOutBoxesBefore += num(row.TransferOutBoxesBefore);
    current.totalBoxesToReplacementBefore += num(row.totalBoxesToReplacementBefore);
    current.totalDCBoxBefore += num(row.totalDCBoxBefore);
    current.totalSaleBoxBefore += num(row.totalSaleBoxBefore);
    current.totalRCBox += num(row.totalRCBox);
    current.totalDCBox += num(row.totalDCBox);
    current.purchasedBoxes += num(row.totalPurchaseBox);
    current.soldBoxes += num(row.totalSaleBox);
    current.totalReturnBox += num(row.totalReturnBox);
    current.totalInBoxes += num(row.totalInBoxes);
    current.totalOutBoxes += num(row.totalOutBoxes);
    current.totalBoxesReplacementFrom += num(row.totalBoxesReplacementFrom);
    current.totalPurchaseReturnBox += num(row.totalPurchaseReturnBox);
    current.totalAdjustmentLessBox += num(row.totalAdjustmentLessBox);
    current.totalAdjustmentAddBox += num(row.totalAdjustmentAddBox);
  }

  const stockRows = [];
  let remainingBoxes = 0;
  let valueExclGst = 0;

  for (const item of merged.values()) {
    const remaining = remainingOf(item);
    if (Math.abs(remaining) < 1e-9) continue;
    const product = productsById.get(String(item.productId));
    const store = storesById.get(String(item.storeId));
    const tpPurchase = num(product?.TPPurchase);
    const excl = Number((tpPurchase * remaining).toFixed(2));
    const incl = Number((excl * 1.18).toFixed(2));
    remainingBoxes += remaining;
    valueExclGst += excl;
    stockRows.push({
      productId: String(item.productId),
      productName: String(product?.ProductName || product?.name || ""),
      storeId: String(item.storeId),
      storeName: String(store?.StoreName || store?.name || ""),
      location: String(
        primaryStoreLocationId(store) || product?.Location || "",
      ),
      opening: num(item.TotalopenigQty),
      purchased: num(item.purchasedBoxes),
      sales: num(item.soldBoxes),
      transferIn: num(item.totalInBoxes),
      transferOut: num(item.totalOutBoxes),
      salesReturn: num(item.totalReturnBox),
      purchaseReturn: num(item.totalPurchaseReturnBox),
      dc: num(item.totalDCBox),
      replacement: num(item.totalBoxesReplacementFrom),
      adjLess: num(item.totalAdjustmentLessBox),
      adjAdd: num(item.totalAdjustmentAddBox),
      remaining,
      tpPurchase,
      valueExclGst: excl,
      valueInclGst: incl,
    });
  }

  stockRows.sort((a, b) =>
    `${a.productName}${a.storeName}`.localeCompare(`${b.productName}${b.storeName}`),
  );

  return {
    rows: stockRows,
    totals: {
      lines: stockRows.length,
      remainingBoxes: Number(remainingBoxes.toFixed(4)),
      valueExclGst: Number(valueExclGst.toFixed(2)),
    },
  };
};

export const stockRowsToInventoryLines = (
  stockRows = [],
  { productsById = new Map() } = {},
) => {
  let id = 1;
  const lines = [];
  for (const row of stockRows) {
    if (Math.abs(num(row.remaining)) < 1e-9) continue;
    if (!mongoose.Types.ObjectId.isValid(String(row.productId))) continue;
    if (!mongoose.Types.ObjectId.isValid(String(row.storeId))) continue;
    const product = productsById.get(String(row.productId));
    const location = String(
      row.location || product?.Location?._id || product?.Location || "",
    ).trim();
    if (!location || !mongoose.Types.ObjectId.isValid(location)) continue;
    lines.push({
      id: id++,
      product: new mongoose.Types.ObjectId(String(row.productId)),
      Store: new mongoose.Types.ObjectId(String(row.storeId)),
      Location: new mongoose.Types.ObjectId(location),
      Type: "Open",
      opneingQty: num(row.remaining),
      opneingQtyValueExclGst: num(row.valueExclGst),
      opneingQtyValueInclGst: num(row.valueInclGst),
    });
  }
  return lines;
};
