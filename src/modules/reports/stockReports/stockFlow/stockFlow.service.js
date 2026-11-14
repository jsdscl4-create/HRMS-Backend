import { AppError } from "../../../../errors/AppError.js";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { addDays, fyJuly1FromDay } from "../../../../utils/date.js";
import { asNum, round2 } from "../../../../utils/number.js";
import { idOf, productIdOf } from "../../../../utils/objectId.js";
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

const normalizeStores = (body) => {
  if (Array.isArray(body.stores) && body.stores.length) {
    return [...new Set(body.stores.map(String))];
  }
  if (body.store) return [String(body.store)];
  return [];
};

/** Old opening lines: filter by Store only when Store is set. */
const openingLinesForStores = (openingDoc, stores) => {
  const lines = openingDoc?.InvoetoryData || [];
  const storeSet = new Set((stores || []).map(String).filter(Boolean));
  if (!storeSet.size) return lines;
  return lines.filter((line) => {
    const lineStore = idOf(line?.Store);
    if (!lineStore) return true;
    return storeSet.has(lineStore);
  });
};

/**
 * Same windows + math as JS-ERP getStockFlowReport (fast single-pass buckets).
 */
export const stockFlowReportService = async (body) => {
  const t0 = Date.now();
  const { dateFrom, dateTo, location, qtyType } = body;
  const stores = normalizeStores(body);

  if (!stores.length) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.storeNotFound);
  }

  const fyStart = fyJuly1FromDay(dateFrom);
  const dayBeforeFy = addDays(fyStart, -1);
  const dayBeforeStart = addDays(dateFrom, -1);
  const hasOpeningWindow = Boolean(
    dayBeforeStart && dayBeforeStart >= fyStart,
  );

  const [locationDoc, storeDocs, openingDoc] = await Promise.all([
    repo.findLocationById(location),
    repo.findStoresByIds(stores),
    repo.findOpeningInventoryForDate(fyStart),
  ]);

  if (!locationDoc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.locationNotFound);
  }
  if (!storeDocs.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.storeNotFound);
  }

  const foundIds = new Set(storeDocs.map((doc) => String(doc._id)));
  const missing = stores.filter((id) => !foundIds.has(String(id)));
  if (missing.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.storeNotFound);
  }

  const preFrom = openingDoc?.DateStart || fyStart;
  const preTo = dayBeforeFy;
  const openFrom = fyStart;
  const openTo = hasOpeningWindow ? dayBeforeStart : null;
  const periodFrom = dateFrom;
  const periodTo = dateTo;
  const rangeEnd = dateTo;

  const buckets = await repo.loadStockFlowBuckets({
    stores,
    preFrom,
    preTo,
    openFrom,
    openTo,
    periodFrom,
    periodTo,
    rangeEnd,
    fyStart,
  });

  const byProduct = new Map();

  const ensure = (key, productId) => {
    if (!byProduct.has(key)) {
      byProduct.set(key, {
        productId,
        pre: {},
        open: {},
        period: {},
        adj: {},
        openingQty: 0,
      });
    }
    return byProduct.get(key);
  };

  // Year opening qty (store filter only — same as old)
  for (const line of openingLinesForStores(openingDoc, stores)) {
    const productId = line?.product;
    if (productId == null) continue;
    const key = String(productId);
    ensure(key, productId).openingQty += q(line.opneingQty);
  }

  const applyBuckets = (rows, names) => {
    for (const row of rows || []) {
      if (row._id == null || row._id === "") continue;
      const key = String(row._id);
      const b = ensure(key, row._id);
      if (row.pre) b.pre[names.pre] = (b.pre[names.pre] || 0) + q(row.pre);
      if (row.open) b.open[names.open] = (b.open[names.open] || 0) + q(row.open);
      if (row.period) {
        b.period[names.period] = (b.period[names.period] || 0) + q(row.period);
      }
    }
  };

  applyBuckets(buckets.purchase, {
    pre: "purchase",
    open: "purchase",
    period: "purchase",
  });
  applyBuckets(buckets.rc, { pre: "rc", open: "rc", period: "rc" });
  applyBuckets(buckets.sale, { pre: "sale", open: "sale", period: "sale" });
  applyBuckets(buckets.dc, { pre: "dc", open: "dc", period: "dc" });
  applyBuckets(buckets.salesReturn, {
    pre: "sret",
    open: "sret",
    period: "sret",
  });
  applyBuckets(buckets.purchaseReturn, {
    pre: "pret",
    open: "pret",
    period: "pret",
  });
  applyBuckets(buckets.transferOut, {
    pre: "tout",
    open: "tout",
    period: "tout",
  });
  applyBuckets(buckets.transferIn, {
    pre: "tin",
    open: "tin",
    period: "tin",
  });
  applyBuckets(buckets.replacementFrom, {
    pre: "repl",
    open: "repl",
    period: "repl",
  });

  for (const row of buckets.replacementBefore || []) {
    if (row._id == null) continue;
    const key = String(row._id);
    const b = ensure(key, row._id);
    b.pre.replTo = (b.pre.replTo || 0) + q(row.pre);
  }

  for (const row of buckets.adjustment || []) {
    if (row._id == null) continue;
    const key = String(row._id);
    const b = ensure(key, row._id);
    b.adj.less = (b.adj.less || 0) + q(row.periodLess);
    b.adj.add = (b.adj.add || 0) + q(row.periodAdd);
    b.adj.openLess = (b.adj.openLess || 0) + q(row.openLess);
    b.adj.openAdd = (b.adj.openAdd || 0) + q(row.openAdd);
  }

  const productIds = [...byProduct.keys()].map(productIdOf).filter(Boolean);
  const skus = await repo.findSkusByIds(productIds);
  const productMap = new Map(skus.map((sku) => [String(sku._id), sku]));

  const rows = [];
  for (const [key, b] of byProduct) {
    const product = productMap.get(key);
    const pcs = product?.PcsinBox || 1;
    const boxInCarton = pack(product?.BoxinCarton);
    const pcsForUnit = asNum(product?.PcsinBox) || 0;

    const prePurchase = b.pre.purchase || 0;
    const preRc = b.pre.rc || 0;
    const preTin = b.pre.tin || 0;
    const preSret = b.pre.sret || 0;
    const prePret = b.pre.pret || 0;
    const preTout = b.pre.tout || 0;
    const preReplTo = b.pre.replTo || 0;
    const preDc = b.pre.dc || 0;
    const preSale = b.pre.sale || 0;

    const openPurchase = b.open.purchase || 0;
    const openRc = b.open.rc || 0;
    const openTin = b.open.tin || 0;
    const openSret = b.open.sret || 0;
    const openPret = b.open.pret || 0;
    const openTout = b.open.tout || 0;
    const openRepl = b.open.repl || 0;
    const openDc = b.open.dc || 0;
    const openSale = b.open.sale || 0;

    const purchasedBoxes = b.period.purchase || 0;
    const totalRCBox = b.period.rc || 0;
    const totalInBoxes = b.period.tin || 0;
    const totalReturnBox = b.period.sret || 0;
    const totalPurchaseReturnBox = b.period.pret || 0;
    const totalOutBoxes = b.period.tout || 0;
    const totalBoxesReplacementFrom = b.period.repl || 0;
    const totalDCBox = b.period.dc || 0;
    const soldBoxes = b.period.sale || 0;
    const totalAdjustmentLessBox = b.adj.less || 0;
    const totalAdjustmentAddBox = b.adj.add || 0;
    const openAdjLess = b.adj.openLess || 0;
    const openAdjAdd = b.adj.openAdd || 0;
    const adjLessForRemaining = openAdjLess + totalAdjustmentLessBox;
    const adjAddForRemaining = openAdjAdd + totalAdjustmentAddBox;
    const openingQty = b.openingQty || 0;

    const openingNet =
      openPurchase +
      openRc +
      openTin +
      openSret -
      openPret -
      openTout -
      openRepl -
      openDc -
      openSale -
      openAdjLess +
      openAdjAdd;

    const openingBoxes =
      openingQty +
      prePurchase +
      preRc +
      preTin +
      preSret -
      prePret -
      preTout -
      preReplTo -
      preDc -
      preSale +
      openingNet;

    const remainingBoxes =
      openingQty +
      prePurchase +
      preRc +
      preTin +
      preSret -
      prePret -
      preTout -
      preReplTo -
      preDc -
      preSale +
      (openPurchase + purchasedBoxes) +
      (openRc + totalRCBox) +
      (openTin + totalInBoxes) +
      (openSret + totalReturnBox) -
      (openPret + totalPurchaseReturnBox) -
      (openTout + totalOutBoxes) -
      (openRepl + totalBoxesReplacementFrom) -
      (openDc + totalDCBox) -
      (openSale + soldBoxes) -
      adjLessForRemaining +
      adjAddForRemaining;

    const tpSale = asNum(product?.TPSale);
    const retailPrice = asNum(product?.RetailPrice);
    const remainingValue = Number((tpSale * remainingBoxes).toFixed(2));
    const remainingValueWithGst = Number(
      (
        (retailPrice / 100) * 18 * remainingBoxes +
        tpSale * remainingBoxes
      ).toFixed(2),
    );

    const productName = product?.ProductName || "Unknown";
    const row = {
      id: key,
      skuName: productName,
      skuCode:
        product?.salesFlowRef || product?.code || product?.mastercode || "",
      openingBoxes: round2(openingBoxes),
      openingCarton: round2(openingBoxes / boxInCarton),
      openingUnit: round2(openingBoxes * pcs),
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
      adjLessBoxes: round2(totalAdjustmentLessBox),
      adjLessCarton: round2(totalAdjustmentLessBox / boxInCarton),
      adjLessUnit: round2(totalAdjustmentLessBox * pcs),
      adjAddBoxes: round2(totalAdjustmentAddBox),
      adjAddCarton: round2(totalAdjustmentAddBox / boxInCarton),
      adjAddUnit: round2(totalAdjustmentAddBox * pcs),
      remainingBoxes: round2(remainingBoxes),
      remainingCarton: round2(remainingBoxes / boxInCarton),
      remainingUnit: round2(remainingBoxes * pcs),
      remainingValue: Number.isFinite(remainingValue) ? remainingValue : 0,
      remainingValueWithGst: Number.isFinite(remainingValueWithGst)
        ? remainingValueWithGst
        : 0,
    };

    const hasMovement = [
      row.openingBoxes,
      row.purchasedBoxes,
      row.saleBoxes,
      row.rcBoxes,
      row.dcBoxes,
      row.transferInBoxes,
      row.transferOutBoxes,
      row.salesReturnBoxes,
      row.purchaseReturnBoxes,
      row.replacementBoxes,
      row.adjLessBoxes,
      row.adjAddBoxes,
      row.remainingBoxes,
    ].some((n) => q(n) !== 0);

    if (productName !== "Unknown" || hasMovement) {
      rows.push(row);
    }
  }

  rows.sort((a, b) => String(a.skuName).localeCompare(String(b.skuName)));
  const indexed = rows.map((row, index) => ({ ...row, index: index + 1 }));

  const storeNames = storeDocs.map(
    (doc) => doc.StoreName || doc.code || String(doc._id),
  );
  const storeCodes = storeDocs.map(
    (doc) => doc.code || doc.StoreName || String(doc._id),
  );

  return {
    meta: {
      companyName: "PearlDynamic Pvt Ltd",
      companyAddress: "C20 Site Karachi, Karachi",
      companyContact: "---- | info@PearlDynamic | www.pearldynamic.com",
      reportTitle: labels.stockFlowReport,
      generatedAt: new Date().toISOString(),
      dateFrom,
      dateTo,
      qtyType,
      fyStart,
      dayBeforeFy,
      dayBeforeStart,
      hasOpeningWindow,
      ms: Date.now() - t0,
      locationId: location,
      locationName: locationDoc.LocationName || "",
      storeId: stores[0],
      storeIds: stores,
      storeName: storeNames.join(", "),
      storeCode: storeCodes.join(", "),
      storeNames,
      storeCodes,
    },
    rows: indexed,
    totals: sumStockFlowTotals(indexed),
  };
};
