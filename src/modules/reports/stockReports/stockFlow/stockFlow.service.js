import { AppError } from "../../../../errors/AppError.js";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { addDays, fyJuly1FromDay } from "../../../../utils/date.js";
import { asNum } from "../../../../utils/number.js";
import {
  buildStockFlowRows,
  collectMapIds,
  ensureStockFlowAcc,
  foldRangeAggregates,
  openingLinesForSite,
  productIdOf,
  sumStockFlowTotals,
} from "../../../../utils/stockFlow.js";
import { StockFlowRepository as repo } from "./stockFlow.repository.js";

const normalizeStores = (body) => {
  if (Array.isArray(body.stores) && body.stores.length) {
    return [...new Set(body.stores.map(String))];
  }
  if (body.store) return [String(body.store)];
  return [];
};

/**
 * Same windows as JS-ERP StockFlowReportControllar:
 *   fyStart  = July 1 of FY containing dateFrom
 *   pre      = opening inventory DateStart → day before FY
 *   open     = FY start → day before dateFrom (if any)
 *   period   = dateFrom → dateTo  (display columns)
 */
export const stockFlowReportService = async (body) => {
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
  const siteOpeningLines = openingLinesForSite(openingDoc, location, stores);

  const [preAgg, openAgg, periodAgg] = await Promise.all([
    preFrom && preTo && preFrom <= preTo
      ? repo.loadRangeAggregates(location, stores, preFrom, preTo, "pre")
      : Promise.resolve(null),
    hasOpeningWindow && openFrom && openTo
      ? repo.loadRangeAggregates(location, stores, openFrom, openTo, "open")
      : Promise.resolve(null),
    repo.loadRangeAggregates(
      location,
      stores,
      periodFrom,
      periodTo,
      "period",
    ),
  ]);

  // mainMap: YO + pre(Before) + open(Current) + period(Current)
  // openMap: open(Current) only — so period cols = main − open
  const mainMap = new Map();
  for (const line of siteOpeningLines) {
    const id = productIdOf(line.product);
    if (!id) continue;
    ensureStockFlowAcc(mainMap, id).TotalopenigQty += asNum(line.opneingQty);
  }
  foldRangeAggregates(mainMap, preAgg, "before");
  foldRangeAggregates(mainMap, openAgg, "current");
  foldRangeAggregates(mainMap, periodAgg, "current");

  const openMap = new Map();
  foldRangeAggregates(openMap, openAgg, "current");

  const productIds = collectMapIds(mainMap, openMap);
  const skus = await repo.findSkusByIds(productIds);
  const productMap = new Map(skus.map((sku) => [String(sku._id), sku]));

  const rows = buildStockFlowRows(mainMap, openMap, productMap)
    .sort((a, b) => a.skuName.localeCompare(b.skuName))
    .map((row, index) => ({ ...row, index: index + 1 }));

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
      locationId: location,
      locationName: locationDoc.LocationName || "",
      storeId: stores[0],
      storeIds: stores,
      storeName: storeNames.join(", "),
      storeCode: storeCodes.join(", "),
      storeNames,
      storeCodes,
    },
    rows,
    totals: sumStockFlowTotals(rows),
  };
};
