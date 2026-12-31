import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { Voucher } from "../../../model/voucher.model.js";
import { resolveAdminAccountId } from "../../../utils/administrativeAccounts.js";
import { addDays } from "../../../utils/date.js";
import { toObjectId } from "../../../utils/objectId.js";
import { buildSalesCostVoucherNumber } from "../../../utils/voucherCode.js";
import { Administrative } from "../../setups/accountSetups/administrative/administrative.model.js";
import { OpeningInventory } from "../../setups/openings/openingInventory/openingInventory.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { Store as StoreModel } from "../../setups/userSetups/store/store.model.js";
import { OrderDc } from "../../distributor/deliveryChallan/deliveryChallan.model.js";
import { DistrbutorInvoice } from "../../distributor/saleInvoice/saleInvoice.model.js";
import { PurchaseInvoice } from "../../transactions/purchaseInovice/purchaseInvoice.model.js";
import { SalesInvoice } from "../../transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../../transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import {
  asDay,
  buildCostingOpeningMap,
  buildCostingProductMaps,
  buildCostingVoucherLine,
  buildOpeningMap,
  buildProductMaps,
  dayRange,
  dcLineBoxes,
  ensureSoldProductsOnRateMap,
  isDistributorFlag,
  mergeOpeningAndPurchases,
  openingInventoryLines,
  rateMapFromAvgRateData,
  replaceCostVoucher,
  salesLineBoxes,
} from "./costing.helpers.js";
import {
  resolveVoucherAmount,
  voucherAmountExpr,
} from "../../../utils/voucherAmount.js";

/** Posted sales / returns / purchases for Costing: true or "true". */
const postedStatusMatch = {
  $in: [true, "true"],
};

/** Sales-invoice posting keeps the previous purchase status match. */
const postingPurchaseStatusMatch = {
  $in: [true, "true", "True", "Post", "Posted", 1, "1"],
};

/** Delivered DCs: PostStatus "Deliverd" or "Delivered". */
const dcCostingStatuses = {
  $in: ["Deliverd", "Delivered"],
};

const isByTpPurchase = (value) =>
  value === true || value === "true" || value === 1 || value === "1";

const RESULT_CAP = 100;
const AMOUNT_TOLERANCE = 0.01;

let costingRunInProgress = false;

const toObjectIdOrString = (value) => {
  const text = String(value ?? "").trim();
  return text || undefined;
};

const storeFilter = (store) => {
  const text = String(store || "").trim();
  if (!text) return {};
  const objectId = toObjectId(text);
  return {
    Store: objectId ? { $in: [text, objectId] } : text,
  };
};

const storeMatches = (rowStore, reqStore) => {
  if (!reqStore) return true;
  return String(rowStore ?? "") === String(reqStore);
};

/** Native collection — avoids Boolean PostStatus cast on legacy "True"/"Post". */
const findDocs = async (Model, match, projection) => {
  const cursor = Model.collection.find(match);
  if (projection && typeof projection === "object") {
    cursor.project(projection);
  }
  return cursor.toArray();
};

const countDocs = (Model, match) => Model.collection.countDocuments(match);

const capResults = (rows) =>
  Array.isArray(rows) && rows.length > RESULT_CAP
    ? rows.slice(0, RESULT_CAP)
    : rows || [];

const findOpeningInventoryForEndDate = async (endDate) => {
  const day = asDay(endDate);
  const openingInventory = await OpeningInventory.collection.findOne({
    DateStart: { $lte: day },
    DateEnd: { $gte: day },
  });

  if (!openingInventory) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `No Opening Inventory found for date ${day}. Please create opening inventory first.`,
    );
  }
  return openingInventory;
};

const assertCostingDates = (startDate, endDate, fyStart) => {
  const start = asDay(startDate);
  const end = asDay(endDate);
  if (start && end && start > end) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "endDate must be on or after startDate",
    );
  }
  if (start && fyStart && start < fyStart) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `startDate ${start} is before the financial year start ${fyStart}.`,
    );
  }
};

const withCostingRunLock = async (fn) => {
  if (costingRunInProgress) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      "Costing recalculation is already running. Wait for it to finish.",
    );
  }
  costingRunInProgress = true;
  try {
    return await fn();
  } finally {
    costingRunInProgress = false;
  }
};

const aggregatePurchases = async ({
  fyStart,
  endDate,
  store,
  postStatus = postedStatusMatch,
}) => {
  const match = {
    ...dayRange("PurchaseInvoiceDate", fyStart, endDate),
    PostStatus: postStatus,
    ...storeFilter(store),
  };

  return PurchaseInvoice.collection.aggregate([
    { $match: match },
    { $unwind: "$PurchaseData" },
    {
      $group: {
        _id: {
          product: "$PurchaseData.product",
          Store: "$Store",
        },
        totalGrossAmount: {
          $sum: voucherAmountExpr("$PurchaseData.GrossAmount"),
        },
        totalBox: {
          $sum: voucherAmountExpr("$PurchaseData.totalBox"),
        },
        invoiceCount: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        product: "$_id.product",
        Store: "$_id.Store",
        totalGrossAmount: 1,
        totalBox: 1,
        invoiceCount: 1,
      },
    },
  ]).toArray();
};

const collectSoldProductRows = async ({ startDate, endDate, store }) => {
  const rangeStore = {
    ...storeFilter(store),
  };
  const rows = [];
  const pushLines = (docs, field) => {
    for (const doc of docs) {
      for (const line of doc?.[field] || []) {
        rows.push({ product: line.product, Store: doc.Store });
      }
    }
  };

  const sales = await findDocs(
    SalesInvoice,
    {
      ...dayRange("SalesInvoiceDate", startDate, endDate),
      PostStatus: postedStatusMatch,
      ...rangeStore,
    },
    { Store: 1, "SalesData.product": 1 },
  );
  pushLines(sales, "SalesData");

  const returns = await findDocs(
    SalesInvoiceReturn,
    {
      ...dayRange("SalesInvoiceReturnDate", startDate, endDate),
      PostStatus: postedStatusMatch,
      ...rangeStore,
    },
    {
      Store: 1,
      "SalesData.product": 1,
      "SalesReturnData.product": 1,
    },
  );
  for (const doc of returns) {
    pushLines(
      [{ ...doc, SalesData: doc.SalesData || doc.SalesReturnData || [] }],
      "SalesData",
    );
  }

  const dcs = await findDocs(
    OrderDc,
    {
      ...dayRange("DCDate", startDate, endDate),
      PostStatus: dcCostingStatuses,
      ...rangeStore,
    },
    { Store: 1, "DCData.product": 1 },
  );
  pushLines(dcs, "DCData");

  return rows;
};

/** Sales posting rate map. Unchanged: every store, no sold-product rows. */
export const buildServerRateMap = async ({ endDate, store, startDate } = {}) => {
  const openingInventory = await findOpeningInventoryForEndDate(endDate);
  const fyStart = asDay(openingInventory.DateStart);
  const fyEnd = asDay(openingInventory.DateEnd);
  assertCostingDates(startDate || fyStart, endDate, fyStart);
  const inventoryData = Array.isArray(openingInventory.InvoetoryData)
    ? openingInventory.InvoetoryData
    : [];
  const { tpMap, nameToId, productNameMap } = await buildProductMaps(Sku);
  const openingMap = buildOpeningMap(
    inventoryData,
    undefined,
    tpMap,
    nameToId,
  );
  const purchaseRows = await aggregatePurchases({
    fyStart,
    endDate,
    postStatus: postingPurchaseStatusMatch,
  });
  const rateMap = mergeOpeningAndPurchases(openingMap, purchaseRows, nameToId);
  return {
    openingInventory,
    fyStart,
    fyEnd,
    openingMap,
    rateMap,
    nameToId,
    tpMap,
    productNameMap,
    store: toObjectIdOrString(store),
  };
};

export const buildCostingRateMap = async ({
  endDate,
  store,
  startDate,
  byTpPurchase = false,
} = {}) => {
  const openingInventory = await findOpeningInventoryForEndDate(endDate);
  const fyStart = asDay(openingInventory.DateStart);
  const fyEnd = asDay(openingInventory.DateEnd);
  assertCostingDates(startDate || fyStart, endDate, fyStart);
  const inventoryData = openingInventoryLines(openingInventory);
  const { tpMap, nameToId, productNameMap, discountMap } =
    await buildCostingProductMaps(Sku);
  const reqStore = toObjectIdOrString(store);
  const openingMap = buildCostingOpeningMap(
    inventoryData,
    reqStore,
    tpMap,
    nameToId,
  );
  const purchaseRows = await aggregatePurchases({
    fyStart,
    endDate,
    store: reqStore,
  });
  const rateMap = mergeOpeningAndPurchases(
    openingMap,
    purchaseRows,
    nameToId,
    tpMap,
    byTpPurchase,
  );
  const soldRows = await collectSoldProductRows({
    startDate: asDay(startDate) || fyStart,
    endDate: asDay(endDate),
    store: reqStore,
  });
  ensureSoldProductsOnRateMap(
    rateMap,
    soldRows,
    nameToId,
    tpMap,
    byTpPurchase,
  );
  return {
    openingInventory,
    fyStart,
    fyEnd,
    openingMap,
    rateMap,
    nameToId,
    tpMap,
    discountMap,
    productNameMap,
    store: reqStore,
  };
};

const resolveCostingAccounts = async () => {
  const admin = await Administrative.findOne().lean();
  if (!admin) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Administrative settings not found",
    );
  }
  const finishedGoodsAccount = resolveAdminAccountId(admin, "finishedGoods");
  const costOfSalesAccount =
    resolveAdminAccountId(admin, "COSTOFSALES") ||
    resolveAdminAccountId(admin, "costOfGoodsSold");
  if (!finishedGoodsAccount || !costOfSalesAccount) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Administrative account missing: finishedGoods and COSTOFSALES",
    );
  }
  return { finishedGoodsAccount, costOfSalesAccount };
};

const rateRowsFromMap = (rateMap, store, discountMap = {}) =>
  Object.values(rateMap || {})
    .filter((row) => row && typeof row === "object" && storeMatches(row.Store, store))
    .map((row) => {
      const avgRate = Number(row.ratePerBox) || 0;
      const combinedQty = Number(row.combinedQty) || 0;
      const combinedValue = Number(row.combinedValue) || 0;
      const discountPercentage = Number(discountMap[String(row.product)]) || 0;
      const netRate = Number(
        (avgRate - (avgRate * discountPercentage) / 100).toFixed(4),
      );
      return {
        product: row.product,
        Store: row.Store,
        openingQty: Number(row.openingQty) || 0,
        openingValue: Number(row.openingValue) || 0,
        purchaseQty: Number(row.purchaseQty) || 0,
        purchaseValue: Number(row.purchaseValue) || 0,
        totalGrossAmount: combinedValue,
        totalBox: combinedQty,
        avgRate,
        invoiceCount: Number(row.invoiceCount) || 0,
        combinedQty,
        combinedValue,
        ratePerBox: avgRate,
        discountPercentage,
        netRate,
      };
    });

export const getAvgRateReportService = async ({
  startDate,
  endDate,
  Store,
  ByTpPurchase,
  Distributor,
} = {}) => {
  const reportEndDate = asDay(endDate);
  const reportStartDate = asDay(startDate) || reportEndDate;
  const store = toObjectIdOrString(Store);
  const byTpPurchase = isByTpPurchase(ByTpPurchase);

  const { fyStart, fyEnd, rateMap, discountMap } = await buildCostingRateMap({
    endDate: reportEndDate,
    startDate: reportStartDate,
    store,
    byTpPurchase,
  });

  const data = rateRowsFromMap(rateMap, store, discountMap).sort((a, b) =>
    String(a.product).localeCompare(String(b.product)),
  );

  const grandTotalGross = data.reduce(
    (sum, row) => sum + (Number(row.totalGrossAmount) || 0),
    0,
  );
  const grandTotalBox = data.reduce(
    (sum, row) => sum + (Number(row.totalBox) || 0),
    0,
  );
  const grandAvgRate =
    grandTotalBox > 0 ? grandTotalGross / grandTotalBox : 0;

  return {
    financialYear: { start: fyStart, end: fyEnd },
    dateRange: { startDate: reportStartDate, endDate: reportEndDate },
    totalProducts: data.length,
    grandTotal: {
      grossAmount: grandTotalGross,
      totalBox: grandTotalBox,
      avgRate: Number(grandAvgRate.toFixed(4)),
    },
    data,
  };
};

export const getRatesPreviewService = async ({
  endDate,
  Store,
  startDate,
  ByTpPurchase,
  Distributor,
} = {}) =>
  getAvgRateReportService({
    startDate,
    endDate,
    Store,
    ByTpPurchase,
    Distributor,
  });

export const getPurchaseReportService = async ({ endDate, Store } = {}) => {
  const reportEndDate = asDay(endDate);
  const store = toObjectIdOrString(Store);
  const openingInventory = await findOpeningInventoryForEndDate(reportEndDate);
  const fyStart = asDay(openingInventory.DateStart);
  const fyEnd = asDay(openingInventory.DateEnd);
  const { nameToId, discountMap } = await buildCostingProductMaps(Sku);

  const purchases = await aggregatePurchases({
    fyStart,
    endDate: reportEndDate,
    store,
  });

  const data = purchases.map((row) => {
    const totalBox = Number(row.totalBox) || 0;
    const totalGrossAmount = Number(row.totalGrossAmount) || 0;
    const avgRate = totalBox > 0 ? totalGrossAmount / totalBox : 0;
    const product = nameToId[String(row.product)] || row.product;
    const discountPercentage = Number(discountMap[String(product)]) || 0;
    const netRate = Number(
      (avgRate - (avgRate * discountPercentage) / 100).toFixed(4),
    );
    return {
      product,
      Store: row.Store,
      totalBox,
      totalGrossAmount,
      avgRate: Number(Number(avgRate).toFixed(4)),
      discountPercentage,
      netRate,
      invoiceCount: Number(row.invoiceCount) || 0,
    };
  });

  const grandTotalGross = data.reduce(
    (sum, row) => sum + row.totalGrossAmount,
    0,
  );
  const grandTotalBox = data.reduce((sum, row) => sum + row.totalBox, 0);
  const grandAvgRate =
    grandTotalBox > 0 ? grandTotalGross / grandTotalBox : 0;

  return {
    financialYear: { start: fyStart, end: fyEnd },
    dateRange: { startDate: fyStart, endDate: reportEndDate },
    totalProducts: data.length,
    grandTotal: {
      grossAmount: grandTotalGross,
      totalBox: grandTotalBox,
      avgRate: Number(grandAvgRate.toFixed(4)),
    },
    data,
  };
};

const missingRateMessage = (docNo, products) =>
  `Document ${docNo} has boxes but no average rate or TPPurchase for ${products.join(", ")}. Old voucher was kept. Set TPPurchase on the SKU, or post opening inventory / purchases, then recalculate costing.`;

const costDocumentLines = ({
  items,
  boxesOf,
  rateMap,
  store,
  discountMap,
  nameToId,
  tpMap,
}) => {
  const lines = [];
  const missingProducts = [];
  let totalCost = 0;
  for (const item of items || []) {
    const boxes = boxesOf(item);
    const line = buildCostingVoucherLine(
      item.product,
      boxes,
      rateMap,
      store,
      discountMap,
      nameToId,
    );
    lines.push(line);
    if (line.missingRate) missingProducts.push(String(line.product));
    totalCost += line.cost;
  }
  totalCost = Number(Number(totalCost).toFixed(4));
  return {
    lines,
    totalCost,
    missingRate: missingProducts.length > 0,
    missingProducts: [...new Set(missingProducts)],
  };
};

const coVoucherDoc = ({
  invoice,
  totalCost,
  finishedGoodsAccount,
  costOfSalesAccount,
}) => ({
  VoucherType: "Co",
  VoucherNumber: buildSalesCostVoucherNumber(invoice.SalesInvoice),
  VoucherDate: new Date(invoice.SalesInvoiceDate),
  status: true,
  TotalDebit: totalCost,
  TotalCredit: totalCost,
  VoucharData: [
    {
      Account: finishedGoodsAccount,
      Credit: totalCost,
      Debit: 0,
      store: invoice.Store,
    },
    {
      Account: costOfSalesAccount,
      Debit: totalCost,
      Credit: 0,
      store: invoice.Store,
    },
  ],
});

const corVoucherDoc = ({
  returnNumber,
  salesReturn,
  totalCost,
  finishedGoodsAccount,
  costOfSalesAccount,
}) => ({
  VoucherType: "CoR",
  VoucherNumber: `CoR${returnNumber}`,
  VoucherDate: new Date(salesReturn.SalesInvoiceReturnDate),
  Ref: returnNumber,
  status: true,
  TotalDebit: totalCost,
  TotalCredit: totalCost,
  VoucharData: [
    {
      Account: finishedGoodsAccount,
      Debit: totalCost,
      Credit: 0,
      store: salesReturn.Store,
    },
    {
      Account: costOfSalesAccount,
      Credit: totalCost,
      Debit: 0,
      store: salesReturn.Store,
    },
  ],
});

const dcvVoucherDoc = ({
  dc,
  totalCost,
  finishedGoodsAccount,
  costOfSalesAccount,
}) => ({
  VoucherType: "DCV",
  VoucherNumber: `Dcv${dc.DCCode}`,
  VoucherDate: new Date(dc.DCDate),
  status: true,
  TotalDebit: totalCost,
  TotalCredit: totalCost,
  VoucharData: [
    {
      Account: finishedGoodsAccount,
      Credit: totalCost,
      Debit: 0,
      store: dc.Store,
    },
    {
      Account: costOfSalesAccount,
      Debit: totalCost,
      Credit: 0,
      store: dc.Store,
    },
  ],
});

const loadDistributorIds = async () => {
  const rows = await Distributor.collection
    .find({}, { projection: { _id: 1 } })
    .toArray();
  return new Set(rows.map((row) => String(row._id)));
};

/** Posted return voucher numbers for orphan checks — ignore Distributor flag and classification. */
const postedReturnVoucherNumbers = async ({ startDate, endDate, reqStore }) => {
  const returns = await findDocs(
    SalesInvoiceReturn,
    {
      ...dayRange("SalesInvoiceReturnDate", startDate, endDate),
      PostStatus: postedStatusMatch,
      ...storeFilter(reqStore),
    },
    { SalesReturnNumber: 1 },
  );
  const numbers = [];
  for (const row of returns) {
    const returnNumber = String(row.SalesReturnNumber || "").trim();
    if (!returnNumber) continue;
    numbers.push(
      `RSO${returnNumber}`,
      `CoR${returnNumber}`,
      `COR${returnNumber}`,
    );
  }
  return numbers;
};

const buildCoBatch = async ({
  startDate,
  endDate,
  reqStore,
  rateMap,
  discountMap,
  nameToId,
  tpMap,
  finishedGoodsAccount,
  costOfSalesAccount,
}) => {
  const salesInvoices = await findDocs(
    SalesInvoice,
    {
      ...dayRange("SalesInvoiceDate", startDate, endDate),
      PostStatus: postedStatusMatch,
      ...storeFilter(reqStore),
    },
    {
      SalesInvoice: 1,
      SalesInvoiceDate: 1,
      Store: 1,
      "SalesData.product": 1,
      "SalesData.totalBox": 1,
      "SalesData.box": 1,
    },
  );

  const docs = [];
  const deleteNumbers = [];
  const results = [];
  const expected = [];
  let errorCount = 0;

  for (const invoice of salesInvoices) {
    const costed = costDocumentLines({
      items: invoice.SalesData || [],
      boxesOf: salesLineBoxes,
      rateMap,
      store: invoice.Store,
      discountMap,
      nameToId,
      tpMap,
    });
    const voucherNumber = buildSalesCostVoucherNumber(invoice.SalesInvoice);
    const doc = coVoucherDoc({
      invoice,
      totalCost: costed.totalCost,
      finishedGoodsAccount,
      costOfSalesAccount,
    });
    docs.push(doc);
    deleteNumbers.push(voucherNumber, `CO${invoice.SalesInvoice}`);
    results.push({
      invoice: invoice.SalesInvoice,
      date: invoice.SalesInvoiceDate,
      store: invoice.Store,
      newTotalCost: costed.totalCost,
    });
    expected.push({
      kind: "Co",
      docNo: invoice.SalesInvoice,
      date: invoice.SalesInvoiceDate,
      Store: invoice.Store,
      missingRate: false,
      lines: costed.lines,
      totalCost: costed.totalCost,
      voucherNumbers: [voucherNumber, `CO${invoice.SalesInvoice}`],
      expectedDoc: doc,
    });
  }

  return {
    salesInvoices,
    docs,
    deleteNumbers,
    results,
    expected,
    errorCount,
  };
};

const buildReturnBatch = async ({
  startDate,
  endDate,
  reqStore,
  rateMap,
  discountMap,
  nameToId,
  tpMap,
  finishedGoodsAccount,
  costOfSalesAccount,
  distributor,
  distributorIds,
}) => {
  const salesReturns = await findDocs(
    SalesInvoiceReturn,
    {
      ...dayRange("SalesInvoiceReturnDate", startDate, endDate),
      PostStatus: postedStatusMatch,
      ...storeFilter(reqStore),
    },
    {
      SalesReturnNumber: 1,
      SalesInvoiceReturnDate: 1,
      Store: 1,
      "SalesData.product": 1,
      "SalesData.totalBox": 1,
      "SalesData.box": 1,
      "SalesReturnData.product": 1,
      "SalesReturnData.totalBox": 1,
      "SalesReturnData.box": 1,
      isDistributor: 1,
      ClientModel: 1,
      Client: 1,
    },
  );

  const docs = [];
  const deleteNumbers = [];
  const results = [];
  const expected = [];
  let errorCount = 0;
  const scopedReturns = [];

  if (distributor) {
    return {
      salesReturns: [],
      docs: [],
      deleteNumbers: [],
      results: [],
      expected: [],
      errorCount: 0,
    };
  }

  for (const salesReturn of salesReturns) {
    scopedReturns.push(salesReturn);

    const returnNumber = salesReturn.SalesReturnNumber;
    const lines = salesReturn.SalesData || salesReturn.SalesReturnData || [];
    const costed = costDocumentLines({
      items: lines,
      boxesOf: salesLineBoxes,
      rateMap,
      store: salesReturn.Store,
      discountMap,
      nameToId,
      tpMap,
    });
    const voucherNumbers = [
      `CoR${returnNumber}`,
      `COR${returnNumber}`,
      `RSO${returnNumber}`,
    ];

    const doc = corVoucherDoc({
      returnNumber,
      salesReturn,
      totalCost: costed.totalCost,
      finishedGoodsAccount,
      costOfSalesAccount,
    });
    docs.push(doc);
    deleteNumbers.push(...voucherNumbers);
    results.push({
      invoice: returnNumber,
      date: salesReturn.SalesInvoiceReturnDate,
      store: salesReturn.Store,
      newTotalCost: costed.totalCost,
    });
      expected.push({
        kind: "CoR",
        docNo: returnNumber,
        date: salesReturn.SalesInvoiceReturnDate,
        Store: salesReturn.Store,
        missingRate: false,
        lines: costed.lines,
        totalCost: costed.totalCost,
        voucherNumbers,
        expectedDoc: doc,
      });
  }

  return {
    salesReturns: scopedReturns,
    docs,
    deleteNumbers,
    results,
    expected,
    errorCount,
  };
};

const buildDcBatch = async ({
  startDate,
  endDate,
  reqStore,
  rateMap,
  discountMap,
  nameToId,
  tpMap,
  finishedGoodsAccount,
  costOfSalesAccount,
}) => {
  const rangeMatch = {
    ...dayRange("DCDate", startDate, endDate),
    ...storeFilter(reqStore),
  };
  const allRangeDcs = await findDocs(OrderDc, rangeMatch, {
    DCCode: 1,
    PostStatus: 1,
  });

  const dcInvoices = await findDocs(
    OrderDc,
    {
      ...rangeMatch,
      PostStatus: dcCostingStatuses,
    },
    {
      DCCode: 1,
      DCDate: 1,
      Store: 1,
      "DCData.product": 1,
      "DCData.DeliveredBox": 1,
      "DCData.totalBox": 1,
      "DCData.box": 1,
      PostStatus: 1,
    },
  );

  const docs = [];
  const deleteNumbers = [];
  const results = [];
  const expected = [];
  const rebuiltCodes = new Set();
  let errorCount = 0;

  for (const dc of dcInvoices) {
    const costed = costDocumentLines({
      items: dc.DCData || [],
      boxesOf: dcLineBoxes,
      rateMap,
      store: dc.Store,
      discountMap,
      nameToId,
      tpMap,
    });
    const voucherNumber = `Dcv${dc.DCCode}`;
    rebuiltCodes.add(String(dc.DCCode));
    const doc = dcvVoucherDoc({
      dc,
      totalCost: costed.totalCost,
      finishedGoodsAccount,
      costOfSalesAccount,
    });
    docs.push(doc);
    deleteNumbers.push(voucherNumber);
    results.push({
      dcCode: dc.DCCode,
      date: dc.DCDate,
      store: dc.Store,
      newTotalCost: costed.totalCost,
    });
    expected.push({
      kind: "DCV",
      docNo: dc.DCCode,
      date: dc.DCDate,
      Store: dc.Store,
      missingRate: false,
      lines: costed.lines,
      totalCost: costed.totalCost,
      voucherNumbers: [voucherNumber],
      expectedDoc: doc,
    });
  }

  void allRangeDcs;
  void rebuiltCodes;

  return {
    dcInvoices,
    docs,
    deleteNumbers,
    results,
    expected,
    errorCount,
  };
};

const collectMatchDiagnostics = async ({ startDate, endDate, reqStore }) => {
  const storePart = storeFilter(reqStore);
  const [salesInRange, salesPosted, distributorInRange, dcCostingEligible] =
    await Promise.all([
      countDocs(SalesInvoice, {
        ...dayRange("SalesInvoiceDate", startDate, endDate),
        ...storePart,
      }),
      countDocs(SalesInvoice, {
        ...dayRange("SalesInvoiceDate", startDate, endDate),
        PostStatus: postedStatusMatch,
        ...storePart,
      }),
      countDocs(DistrbutorInvoice, {
        ...dayRange("InvoiceDate", startDate, endDate),
        ...storePart,
      }),
      countDocs(OrderDc, {
        ...dayRange("DCDate", startDate, endDate),
        PostStatus: dcCostingStatuses,
        ...storePart,
      }),
    ]);

  return { salesInRange, salesPosted, distributorInRange, dcCostingEligible };
};

const buildEmptyHint = (diagnostics, distributor) => {
  if (!diagnostics) return "";
  if (distributor) {
    if (diagnostics.dcCostingEligible === 0) {
      return " No delivered DCs found in this range.";
    }
    return "";
  }
  if (diagnostics.salesPosted > 0) return "";
  if (diagnostics.distributorInRange > 0) {
    return ` Found 0 posted Sales Invoices, but ${diagnostics.distributorInRange} distributor invoice(s) in range — tick For Distributor to cost delivered DCs (DCV).`;
  }
  if (diagnostics.salesInRange > 0) {
    return ` Found ${diagnostics.salesInRange} Sales Invoice(s) in range but none posted — post them first.`;
  }
  return " No posted Sales Invoices in this date/store range.";
};

const buildRebuildPlan = async ({
  startDate,
  endDate,
  Store,
  Distributor,
  rateMap,
}) => {
  const reqStore = toObjectIdOrString(Store);
  const distributor = isDistributorFlag(Distributor);
  const { finishedGoodsAccount, costOfSalesAccount } =
    await resolveCostingAccounts();
  const { discountMap, nameToId, tpMap, productNameMap } =
    await buildCostingProductMaps(Sku);
  const effectiveDiscountMap = discountMap;

  const voucherOpts = {
    startDate: asDay(startDate),
    endDate: asDay(endDate),
    reqStore,
    rateMap,
    discountMap: effectiveDiscountMap,
    nameToId,
    tpMap,
    finishedGoodsAccount,
    costOfSalesAccount,
  };

  let coBatch = {
    salesInvoices: [],
    docs: [],
    deleteNumbers: [],
    results: [],
    expected: [],
    errorCount: 0,
  };
  let dcBatch = {
    dcInvoices: [],
    docs: [],
    deleteNumbers: [],
    results: [],
    expected: [],
    errorCount: 0,
  };

  if (!distributor) {
    coBatch = await buildCoBatch(voucherOpts);
  } else {
    dcBatch = await buildDcBatch(voucherOpts);
  }

  const corBatch = await buildReturnBatch({
    ...voucherOpts,
    distributor,
  });

  return {
    distributor,
    reqStore,
    finishedGoodsAccount,
    costOfSalesAccount,
    tpMap,
    productNameMap,
    nameToId,
    coBatch,
    corBatch,
    dcBatch,
    docs: [...coBatch.docs, ...corBatch.docs, ...dcBatch.docs],
    deleteNumbers: [
      ...coBatch.deleteNumbers,
      ...corBatch.deleteNumbers,
      ...dcBatch.deleteNumbers,
    ],
  };
};

const runVoucherRebuild = async ({
  startDate,
  endDate,
  Store,
  Distributor,
  rateMap,
  openingMapSize = 0,
  fyStart = "",
  fyEnd = "",
  rateDataUsed,
}) => {
  const plan = await buildRebuildPlan({
    startDate,
    endDate,
    Store,
    Distributor,
    rateMap,
  });

  const writeBatch = async (batch, deleteFor) => {
    let successCount = 0;
    let errorCount = batch.errorCount || 0;
    for (let index = 0; index < batch.docs.length; index += 1) {
      const doc = batch.docs[index];
      const result = batch.results[index] || {};
      try {
        const written = await replaceCostVoucher(
          Voucher,
          deleteFor(doc, result),
          doc,
        );
        result.oldVoucherDeleted = written.deletedCount > 0;
        result.error = undefined;
        successCount += 1;
      } catch (error) {
        errorCount += 1;
        result.error = error?.message || "Cost voucher rewrite failed";
      }
      batch.results[index] = result;
    }
    batch.errorCount = errorCount;
    return successCount;
  };

  const coSuccessCount = plan.distributor
    ? 0
    : await writeBatch(plan.coBatch, (doc) => [
        doc.VoucherNumber,
        String(doc.VoucherNumber || "").replace(/^Co/, "CO"),
      ]);
  const corSuccessCount = plan.distributor
    ? 0
    : await writeBatch(plan.corBatch, (doc) => {
        const number = String(doc.Ref || doc.VoucherNumber || "").replace(
          /^CoR/,
          "",
        );
        return [`CoR${number}`, `COR${number}`, `RSO${number}`];
      });
  const dcSuccessCount = plan.distributor
    ? await writeBatch(plan.dcBatch, (doc) => [doc.VoucherNumber])
    : 0;

  const empty = plan.distributor
    ? dcSuccessCount === 0 && corSuccessCount === 0
    : coSuccessCount === 0 && corSuccessCount === 0;

  let diagnostics;
  if (empty) {
    diagnostics = await collectMatchDiagnostics({
      startDate,
      endDate,
      reqStore: plan.reqStore,
    });
  }

  let message = plan.distributor
    ? `Costing recalculation completed. DC Vouchers: ${dcSuccessCount} updated.`
    : `Costing recalculation completed. Co Vouchers: ${coSuccessCount}, CoR Vouchers: ${corSuccessCount} updated.`;

  if (empty) message += buildEmptyHint(diagnostics, plan.distributor);

  return {
    message,
    data: {
      dateRange: {
        startDate: asDay(startDate),
        endDate: asDay(endDate),
      },
      financialYear:
        fyStart || fyEnd ? { start: fyStart, end: fyEnd } : undefined,
      openingInventoryProducts: openingMapSize,
      productsProcessed: Object.keys(rateMap || {}).length,
      totalSalesInvoices: plan.coBatch.salesInvoices.length,
      totalDCs: plan.dcBatch.dcInvoices.length,
      successCount: coSuccessCount,
      errorCount: plan.coBatch.errorCount,
      corSuccessCount,
      corErrorCount: plan.corBatch.errorCount,
      dcSuccessCount,
      dcErrorCount: plan.dcBatch.errorCount,
      ...(diagnostics ? { matchDiagnostics: diagnostics } : {}),
      ...(rateDataUsed != null ? { rateDataUsed } : {}),
      results: capResults(plan.coBatch.results),
      corResults: capResults(plan.corBatch.results),
      dcResults: capResults(plan.dcBatch.results),
    },
  };
};

export const recalculateService = async (body = {}) =>
  withCostingRunLock(async () => {
    const startDate = asDay(body.startDate);
    const endDate = asDay(body.endDate);
    const Store = toObjectIdOrString(body.Store);
    const byTpPurchase = isByTpPurchase(body.ByTpPurchase);
    const { fyStart, fyEnd, openingMap, rateMap } = await buildCostingRateMap({
      endDate,
      startDate,
      store: Store,
      byTpPurchase,
    });

    return runVoucherRebuild({
      startDate,
      endDate,
      Store,
      Distributor: body.Distributor,
      rateMap,
      openingMapSize: Object.keys(openingMap).length,
      fyStart,
      fyEnd,
    });
  });

export const recalculateWithRatesService = async (body = {}) =>
  withCostingRunLock(async () => {
    const rateData = Array.isArray(body.rateData) ? body.rateData : [];
    const byTpPurchase = isByTpPurchase(body.ByTpPurchase);
    if (!byTpPurchase && !rateData.length) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "No rate data provided. Please load Avg Rate Report first.",
      );
    }

    const startDate = asDay(body.startDate);
    const endDate = asDay(body.endDate);
    const Store = toObjectIdOrString(body.Store);
    const distributor = isDistributorFlag(body.Distributor);
    const serverRates = await buildCostingRateMap({
      endDate,
      startDate,
      store: Store,
      byTpPurchase,
    });

    let rateMap = serverRates.rateMap;
    if (!byTpPurchase) {
      rateMap = rateMapFromAvgRateData(rateData, serverRates.nameToId);
      const soldRows = await collectSoldProductRows({
        startDate,
        endDate,
        store: Store,
      });
      ensureSoldProductsOnRateMap(
        rateMap,
        soldRows,
        serverRates.nameToId,
        serverRates.tpMap,
        false,
      );
    }

    const result = await runVoucherRebuild({
      startDate,
      endDate,
      Store,
      Distributor: body.Distributor,
      rateMap,
      openingMapSize: Object.keys(serverRates.openingMap).length,
      fyStart: serverRates.fyStart,
      fyEnd: serverRates.fyEnd,
      rateDataUsed: rateData.length,
    });

    const prefix = isDistributorFlag(body.Distributor)
      ? `Costing recalculation completed (from Avg Rates). DC Vouchers: ${result.data.dcSuccessCount} updated.`
      : `Costing recalculation completed (from Avg Rates). Co Vouchers: ${result.data.successCount}, CoR Vouchers: ${result.data.corSuccessCount} updated.`;

    const hintIdx = result.message.indexOf(" Found ");
    const noIdx = result.message.indexOf(" No ");
    let hint = "";
    if (hintIdx >= 0) hint = result.message.slice(hintIdx);
    else if (noIdx >= 0) hint = result.message.slice(noIdx);
    result.message = prefix + hint;

    return result;
  });

const amountsClose = (a, b) =>
  Math.abs(resolveVoucherAmount(a) - resolveVoucherAmount(b)) <=
  AMOUNT_TOLERANCE;

const voucherAmount = (voucher) => {
  const header =
    resolveVoucherAmount(voucher?.TotalDebit) ||
    resolveVoucherAmount(voucher?.TotalCredit);
  if (header) return header;
  let debit = 0;
  for (const row of voucher?.VoucharData || []) {
    debit += resolveVoucherAmount(row?.Debit);
  }
  return debit;
};

const VERIFY_VOUCHER_PROJECTION = {
  VoucherNumber: 1,
  VoucherDate: 1,
  VoucherType: 1,
  TotalDebit: 1,
  TotalCredit: 1,
  "VoucharData.Account": 1,
  "VoucharData.Debit": 1,
  "VoucharData.Credit": 1,
  "VoucharData.store": 1,
  "VoucharData.Store": 1,
};

const costingVoucherDateMatch = (startDate, endDate) => {
  const next = addDays(endDate, 1);
  return {
    $or: [
      { VoucherDate: { $gte: startDate, $lt: next } },
      {
        VoucherDate: {
          $gte: new Date(`${startDate}T00:00:00.000Z`),
          $lt: new Date(`${next}T00:00:00.000Z`),
        },
      },
    ],
  };
};

const pageVerifyIssues = (issues, query = {}) => {
  const severity = String(query.severity || "").trim();
  const type = String(query.type || "").trim();
  const filtered = issues.filter((issue) => {
    if (severity && issue.severity !== severity) return false;
    if (type && issue.type !== type) return false;
    return true;
  });
  const includeLines =
    query.includeLines !== false &&
    query.includeLines !== "false" &&
    query.includeLines !== 0 &&
    query.includeLines !== "0";
  const limit = Number(query.limit);
  const paginate = Number.isFinite(limit) && limit > 0;
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const start = paginate ? (page - 1) * limit : 0;
  const sliced = paginate ? filtered.slice(start, start + limit) : filtered;
  return {
    issues: includeLines
      ? sliced
      : sliced.map(({ lines, ...issue }) => issue),
    issuesTotal: filtered.length,
    page: paginate ? page : 1,
    limit: paginate ? limit : filtered.length,
  };
};

const issueLines = (lines, productNameMap) =>
  (lines || []).map((line) => ({
    product: line.product,
    productName: productNameMap[String(line.product)] || String(line.product),
    boxes: line.boxes,
    openingQty: line.openingQty,
    openingValue: line.openingValue,
    purchaseQty: line.purchaseQty,
    purchaseValue: line.purchaseValue,
    rate: line.rate,
    discount: line.discountPercentage,
    cost: line.cost,
  }));

const loadStoreNameMap = async () => {
  const rows = await StoreModel.collection
    .find({}, { projection: { StoreName: 1 } })
    .toArray();
  const map = {};
  for (const row of rows) map[String(row._id)] = row.StoreName || "";
  return map;
};

const expectedSides = (kind) => {
  if (kind === "RSO" || kind === "CoR") {
    return {
      fg: { debit: true, credit: false },
      cos: { debit: false, credit: true },
    };
  }
  return {
    fg: { debit: false, credit: true },
    cos: { debit: true, credit: false },
  };
};

const entriesMatch = (voucher, expectedDoc, kind, accounts) => {
  const rows = Array.isArray(voucher?.VoucharData) ? voucher.VoucharData : [];
  if (rows.length !== 2) return false;
  const sides = expectedSides(kind);
  const fg = rows.find(
    (row) => String(row.Account) === String(accounts.finishedGoodsAccount),
  );
  const cos = rows.find(
    (row) => String(row.Account) === String(accounts.costOfSalesAccount),
  );
  if (!fg || !cos) return false;
  const fgOk = sides.fg.debit
    ? amountsClose(fg.Debit, expectedDoc.TotalDebit) && amountsClose(fg.Credit, 0)
    : amountsClose(fg.Credit, expectedDoc.TotalCredit) && amountsClose(fg.Debit, 0);
  const cosOk = sides.cos.debit
    ? amountsClose(cos.Debit, expectedDoc.TotalDebit) && amountsClose(cos.Credit, 0)
    : amountsClose(cos.Credit, expectedDoc.TotalCredit) && amountsClose(cos.Debit, 0);
  return fgOk && cosOk;
};

export const verifyCostingService = async (query = {}) => {
  const startDate = asDay(query.startDate);
  const endDate = asDay(query.endDate);
  const Store = toObjectIdOrString(query.Store);
  const built = await buildCostingRateMap({
    endDate,
    startDate,
    store: Store,
  });
  const { rateMap, tpMap } = built;
  const productNameMap = built.productNameMap || {};

  const plan = await buildRebuildPlan({
    startDate,
    endDate,
    Store,
    Distributor: query.Distributor,
    rateMap,
  });

  const expected = [
    ...plan.coBatch.expected,
    ...plan.corBatch.expected,
    ...plan.dcBatch.expected,
  ];
  const storeNameMap = await loadStoreNameMap();
  const issues = [];

  const allNumbers = [
    ...new Set(expected.flatMap((row) => row.voucherNumbers || [])),
  ];
  const existing = allNumbers.length
    ? await Voucher.collection
        .find(
          { VoucherNumber: { $in: allNumbers } },
          { projection: VERIFY_VOUCHER_PROJECTION },
        )
        .toArray()
    : [];
  const byNumber = new Map();
  for (const voucher of existing) {
    const key = String(voucher.VoucherNumber);
    const list = byNumber.get(key) || [];
    list.push(voucher);
    byNumber.set(key, list);
  }

  let expectedTotal = 0;
  let actualTotal = 0;
  let ok = 0;

  const pushIssue = (issue) => {
    issues.push({
      severity: issue.severity,
      type: issue.type,
      docNo: issue.docNo,
      date: issue.date,
      Store: issue.Store,
      storeName: storeNameMap[String(issue.Store)] || "",
      product: issue.product || "",
      productName: issue.productName || "",
      expected: issue.expected,
      actual: issue.actual,
      message: issue.message,
      lines: issue.lines || [],
    });
  };

  for (const row of expected) {
    const lines = issueLines(row.lines, productNameMap);
    const storeName = storeNameMap[String(row.Store)] || "";
    const found = (row.voucherNumbers || []).flatMap(
      (number) => byNumber.get(String(number)) || [],
    );

    if (row.missingRate) {
      pushIssue({
        severity: "error",
        type: "MISSING_RATE",
        docNo: row.docNo,
        date: row.date,
        Store: row.Store,
        product: row.missingProducts?.[0] || "",
        productName:
          productNameMap[String(row.missingProducts?.[0] || "")] || "",
        expected: null,
        actual: found[0] ? voucherAmount(found[0]) : null,
        message: `Document ${row.docNo} has boxes with no average rate or TPPurchase for ${ (row.missingProducts || []).join(", ") }. Set TPPurchase on the SKU, or post opening inventory / purchases, then recalculate costing.`,
        lines,
      });
      continue;
    }

    expectedTotal += Number(row.totalCost) || 0;
    const primaryNumber = row.voucherNumbers[0];
    const primary = (byNumber.get(String(primaryNumber)) || [])[0];
    const extras = found.filter(
      (voucher) => String(voucher.VoucherNumber) !== String(primaryNumber),
    );
    const duplicates = found.length > 1 || extras.length > 0;

    let docOk = true;
    if (!primary) {
      docOk = false;
      pushIssue({
        severity: "error",
        type: "MISSING_VOUCHER",
        docNo: row.docNo,
        date: row.date,
        Store: row.Store,
        expected: row.totalCost,
        actual: null,
        message: `No ${row.kind} voucher ${primaryNumber} for posted document ${row.docNo}. Run costing recalculate for this date range.`,
        lines,
      });
    } else {
      actualTotal += voucherAmount(primary);
      if (!amountsClose(voucherAmount(primary), row.totalCost)) {
        docOk = false;
        pushIssue({
          severity: "error",
          type: "AMOUNT_MISMATCH",
          docNo: row.docNo,
          date: row.date,
          Store: row.Store,
          expected: row.totalCost,
          actual: voucherAmount(primary),
          message: `Voucher ${primaryNumber} amount ${voucherAmount(primary)} does not match expected cost ${row.totalCost}. Recalculate costing.`,
          lines,
        });
      }
      if (
        !entriesMatch(primary, row.expectedDoc, row.kind, {
          finishedGoodsAccount: plan.finishedGoodsAccount,
          costOfSalesAccount: plan.costOfSalesAccount,
        })
      ) {
        docOk = false;
        pushIssue({
          severity: "error",
          type: "WRONG_ENTRIES",
          docNo: row.docNo,
          date: row.date,
          Store: row.Store,
          expected: row.totalCost,
          actual: voucherAmount(primary),
          message: `Voucher ${primaryNumber} debit/credit accounts or sides are wrong. Recalculate costing so Finished Goods and Cost of Goods Sold match ${row.kind} rules.`,
          lines,
        });
      }
    }

    if (duplicates) {
      docOk = false;
      pushIssue({
        severity: "error",
        type: "DUPLICATE_VOUCHER",
        docNo: row.docNo,
        date: row.date,
        Store: row.Store,
        expected: 1,
        actual: found.length,
        message: `Document ${row.docNo} has more than one costing voucher (${found.map((v) => v.VoucherNumber).join(", ")}). Recalculate costing to keep only ${primaryNumber}.`,
        lines,
      });
    }

    for (const line of row.lines || []) {
      const tp = Number(tpMap[String(line.product)]) || 0;
      if (!(tp > 0) && Number(line.boxes) > 0) {
        pushIssue({
          severity: "warning",
          type: "MISSING_TP",
          docNo: row.docNo,
          date: row.date,
          Store: row.Store,
          product: line.product,
          productName: productNameMap[String(line.product)] || "",
          expected: null,
          actual: line.rate,
          message: `Product ${productNameMap[String(line.product)] || line.product} has no TP. Set TPPurchase on the SKU.`,
          lines,
        });
      } else if (tp > 0 && Number(line.rate) > 0) {
        const drift = Math.abs(Number(line.rate) - tp) / tp;
        if (drift > 0.25) {
          pushIssue({
            severity: "warning",
            type: "RATE_OUTLIER",
            docNo: row.docNo,
            date: row.date,
            Store: row.Store,
            product: line.product,
            productName: productNameMap[String(line.product)] || "",
            expected: tp,
            actual: line.rate,
            message: `Average rate ${line.rate} is more than 25% away from TP ${tp} for ${productNameMap[String(line.product)] || line.product}. Check opening qty/value and purchase gross amounts.`,
            lines,
          });
        }
      }
    }

    if (docOk) ok += 1;
    void storeName;
  }

  const costingTypes = plan.distributor
    ? ["DCV", "Dcv", "RSO", "CoR", "COR"]
    : ["Co", "CO", "RSO", "CoR", "COR"];
  const rangeVouchers = await Voucher.collection
    .find(
      {
        $and: [
          costingVoucherDateMatch(startDate, endDate),
          {
            $or: [
              { VoucherType: { $in: costingTypes } },
              {
                VoucherNumber: {
                  $regex: plan.distributor
                    ? /^(Dcv|RSO|CoR|COR)/
                    : /^(Co|CO|RSO|CoR|COR)/,
                },
              },
            ],
          },
          ...(Store
            ? [
                {
                  "VoucharData.store": {
                    $in: [Store, toObjectId(Store)].filter(Boolean),
                  },
                },
              ]
            : []),
        ],
      },
      { projection: VERIFY_VOUCHER_PROJECTION },
    )
    .toArray();
  const legacy = [];

  const expectedNumbers = new Set(
    expected.flatMap((row) => (row.voucherNumbers || []).map(String)),
  );
  for (const number of await postedReturnVoucherNumbers({
    startDate,
    endDate,
    reqStore: plan.reqStore,
  })) {
    expectedNumbers.add(number);
  }
  const seenOrphans = new Set();
  for (const voucher of [...rangeVouchers, ...legacy]) {
    const number = String(voucher.VoucherNumber || "");
    if (!number || expectedNumbers.has(number) || seenOrphans.has(number)) {
      continue;
    }
    if (Store) {
      const stores = (voucher.VoucharData || []).map((line) =>
        String(line.store || ""),
      );
      if (stores.length && !stores.includes(String(Store))) continue;
    }
    seenOrphans.add(number);
    actualTotal += voucherAmount(voucher);
    pushIssue({
      severity: "warning",
      type: "ORPHAN_VOUCHER",
      docNo: number,
      date: voucher.VoucherDate,
      Store: voucher.VoucharData?.[0]?.store || "",
      expected: null,
      actual: voucherAmount(voucher),
      message: `Voucher ${number} has no posted source document in this range. Delete it or post/restore the source document, then recalculate costing.`,
      lines: [],
    });
  }

  const errorCount = issues.filter((issue) => issue.severity === "error").length;
  const warningCount = issues.filter(
    (issue) => issue.severity === "warning",
  ).length;

  const paged = pageVerifyIssues(issues, query);
  return {
    summary: {
      documents: expected.length,
      ok,
      errors: errorCount,
      warnings: warningCount,
      expectedTotal: Number(expectedTotal.toFixed(4)),
      actualTotal: Number(actualTotal.toFixed(4)),
      difference: Number((actualTotal - expectedTotal).toFixed(4)),
    },
    issues: paged.issues,
    issuesTotal: paged.issuesTotal,
    page: paged.page,
    limit: paged.limit,
  };
};
