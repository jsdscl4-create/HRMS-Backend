import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { Voucher } from "../../../model/voucher.model.js";
import { resolveAdminAccountId } from "../../../utils/administrativeAccounts.js";
import { toObjectId } from "../../../utils/objectId.js";
import { buildSalesCostVoucherNumber } from "../../../utils/voucherCode.js";
import { Administrative } from "../../setups/accountSetups/administrative/administrative.model.js";
import { OpeningInventory } from "../../setups/openings/openingInventory/openingInventory.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { OrderDc } from "../../distributor/deliveryChallan/deliveryChallan.model.js";
import { DistrbutorInvoice } from "../../distributor/saleInvoice/saleInvoice.model.js";
import { PurchaseInvoice } from "../../transactions/purchaseInovice/purchaseInvoice.model.js";
import { SalesInvoice } from "../../transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../../transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import {
  buildOpeningMap,
  buildProductMaps,
  buildVoucherLine,
  bulkReplaceVouchers,
  isDistributorFlag,
  mergeOpeningAndPurchases,
  rateMapFromAvgRateData,
} from "./costing.helpers.js";

/** Plain operators — Model.find uses app-wide trusted patch; native counts use plain too. */
const postedStatusMatch = {
  $in: [true, "true", "True", "Post", "Posted", 1, "1"],
};

/** Distributor costing: only Invoiced DCs (DSI stage — after invoice). */
const dcCostingStatuses = {
  $in: ["Invoiced", "invoiced"],
};

const RESULT_CAP = 100;

const asDay = (value) => String(value || "").trim().slice(0, 10);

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

const dayRange = (field, startDate, endDate) => ({
  [field]: {
    $gte: asDay(startDate),
    $lte: asDay(endDate),
  },
});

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
  const openingInventory = await OpeningInventory.findOne({
    DateStart: { $lte: day },
    DateEnd: { $gte: day },
  }).lean();

  if (!openingInventory) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `No Opening Inventory found for date ${day}. Please create opening inventory first.`,
    );
  }
  return openingInventory;
};

const aggregatePurchases = async ({ fyStart, endDate, store }) => {
  const match = {
    ...dayRange("PurchaseInvoiceDate", fyStart, endDate),
    PostStatus: true,
    ...storeFilter(store),
  };

  return PurchaseInvoice.aggregate([
    { $match: match },
    { $unwind: "$PurchaseData" },
    {
      $group: {
        _id: {
          product: "$PurchaseData.product",
          Store: "$Store",
        },
        totalGrossAmount: {
          $sum: {
            $convert: {
              input: "$PurchaseData.GrossAmount",
              to: "double",
              onError: 0,
              onNull: 0,
            },
          },
        },
        totalBox: {
          $sum: {
            $convert: {
              input: "$PurchaseData.totalBox",
              to: "double",
              onError: 0,
              onNull: 0,
            },
          },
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
  ]);
};

export const buildServerRateMap = async ({ endDate, store }) => {
  const openingInventory = await findOpeningInventoryForEndDate(endDate);
  const fyStart = asDay(openingInventory.DateStart);
  const fyEnd = asDay(openingInventory.DateEnd);
  const inventoryData = Array.isArray(openingInventory.InvoetoryData)
    ? openingInventory.InvoetoryData
    : [];
  // Option A: openingValue = boxes × TPPurchase (fallback OpeningRate / legacy).
  const { tpMap } = await buildProductMaps(Sku);
  const openingMap = buildOpeningMap(
    inventoryData,
    store || undefined,
    tpMap,
  );
  const purchaseRows = await aggregatePurchases({
    fyStart,
    endDate,
    store: store || undefined,
  });
  const rateMap = mergeOpeningAndPurchases(openingMap, purchaseRows);
  return { openingInventory, fyStart, fyEnd, openingMap, rateMap };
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
  const costOfSalesAccount = resolveAdminAccountId(admin, "costOfGoodsSold");
  if (!finishedGoodsAccount || !costOfSalesAccount) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Finished Goods or Cost of Goods Sold account is not configured in Administrative settings",
    );
  }
  return { finishedGoodsAccount, costOfSalesAccount };
};

const rateRowsFromMap = (rateMap) =>
  Object.values(rateMap || {}).map((row) => {
    const avgRate = Number(row.ratePerBox) || 0;
    const combinedQty = Number(row.combinedQty) || 0;
    const combinedValue = Number(row.combinedValue) || 0;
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
    };
  });

export const getAvgRateReportService = async ({
  startDate,
  endDate,
  Store,
} = {}) => {
  const reportEndDate = asDay(endDate);
  const reportStartDate = asDay(startDate) || reportEndDate;
  const store = toObjectIdOrString(Store);

  const { fyStart, fyEnd, rateMap } = await buildServerRateMap({
    endDate: reportEndDate,
    store,
  });

  const data = rateRowsFromMap(rateMap).sort((a, b) =>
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
} = {}) => getAvgRateReportService({ startDate, endDate, Store });

export const getPurchaseReportService = async ({ endDate, Store } = {}) => {
  const reportEndDate = asDay(endDate);
  const store = toObjectIdOrString(Store);
  const openingInventory = await findOpeningInventoryForEndDate(reportEndDate);
  const fyStart = asDay(openingInventory.DateStart);
  const fyEnd = asDay(openingInventory.DateEnd);

  const purchases = await aggregatePurchases({
    fyStart,
    endDate: reportEndDate,
    store,
  });

  const data = purchases.map((row) => {
    const totalBox = Number(row.totalBox) || 0;
    const totalGrossAmount = Number(row.totalGrossAmount) || 0;
    const avgRate = totalBox > 0 ? totalGrossAmount / totalBox : 0;
    return {
      product: row.product,
      Store: row.Store,
      totalBox,
      totalGrossAmount,
      avgRate: Number(Number(avgRate).toFixed(4)),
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

const processCoVouchers = async ({
  startDate,
  endDate,
  reqStore,
  rateMap,
  discountMap,
  nameToId,
  finishedGoodsAccount,
  costOfSalesAccount,
}) => {
  const salesMatch = {
    ...dayRange("SalesInvoiceDate", startDate, endDate),
    PostStatus: postedStatusMatch,
    ...storeFilter(reqStore),
  };

  const salesInvoices = await findDocs(SalesInvoice, salesMatch, {
    SalesInvoice: 1,
    SalesInvoiceDate: 1,
    Store: 1,
    SalesData: 1,
  });

  const bulkItems = [];
  const results = [];
  let errorCount = 0;

  for (const invoice of salesInvoices) {
    try {
      let totalCost = 0;
      for (const item of invoice.SalesData || []) {
        const boxes = Number(item.totalBox) || Number(item.box) || 0;
        const line = buildVoucherLine(
          item.product,
          boxes,
          rateMap,
          invoice.Store,
          discountMap,
          nameToId,
        );
        totalCost += line.cost;
      }
      totalCost = Number(Number(totalCost).toFixed(4));

      const voucherNumber = buildSalesCostVoucherNumber(invoice.SalesInvoice);
      bulkItems.push({
        deleteNumbers: [voucherNumber, `CO${invoice.SalesInvoice}`],
        doc: {
          VoucherType: "Co",
          VoucherNumber: voucherNumber,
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
        },
      });
      results.push({
        invoice: invoice.SalesInvoice,
        date: invoice.SalesInvoiceDate,
        store: invoice.Store,
        newTotalCost: totalCost,
      });
    } catch (err) {
      errorCount += 1;
      results.push({
        invoice: invoice.SalesInvoice,
        error: err?.message || String(err),
      });
    }
  }

  if (bulkItems.length) {
    await bulkReplaceVouchers(Voucher, bulkItems);
  }

  return {
    salesInvoices,
    successCount: bulkItems.length,
    errorCount,
    results: capResults(results),
  };
};

const processReturnCostVouchers = async ({
  startDate,
  endDate,
  reqStore,
  rateMap,
  discountMap,
  nameToId,
  finishedGoodsAccount,
  costOfSalesAccount,
}) => {
  const returnMatch = {
    ...dayRange("SalesInvoiceReturnDate", startDate, endDate),
    PostStatus: postedStatusMatch,
    ...storeFilter(reqStore),
  };

  const salesReturns = await findDocs(SalesInvoiceReturn, returnMatch, {
    SalesReturnNumber: 1,
    SalesInvoiceReturnDate: 1,
    Store: 1,
    SalesData: 1,
    SalesReturnData: 1,
  });

  const bulkItems = [];
  const results = [];
  let errorCount = 0;

  for (const salesReturn of salesReturns) {
    const returnNumber = salesReturn.SalesReturnNumber;
    try {
      let totalCost = 0;
      const lines = salesReturn.SalesData || salesReturn.SalesReturnData || [];
      for (const item of lines) {
        const boxes = Number(item.totalBox) || Number(item.box) || 0;
        const line = buildVoucherLine(
          item.product,
          boxes,
          rateMap,
          salesReturn.Store,
          discountMap,
          nameToId,
        );
        totalCost += line.cost;
      }
      totalCost = Number(Number(totalCost).toFixed(4));

      // Post creates RSO stub; costing sets amounts. Also clear legacy CoR/COR.
      bulkItems.push({
        deleteNumbers: [
          `RSO${returnNumber}`,
          `CoR${returnNumber}`,
          `COR${returnNumber}`,
        ],
        doc: {
          VoucherType: "RSO",
          VoucherNumber: `RSO${returnNumber}`,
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
        },
      });
      results.push({
        invoice: returnNumber,
        date: salesReturn.SalesInvoiceReturnDate,
        store: salesReturn.Store,
        newTotalCost: totalCost,
      });
    } catch (err) {
      errorCount += 1;
      results.push({
        invoice: returnNumber,
        error: err?.message || String(err),
      });
    }
  }

  if (bulkItems.length) {
    await bulkReplaceVouchers(Voucher, bulkItems);
  }

  return {
    salesReturns,
    successCount: bulkItems.length,
    errorCount,
    results: capResults(results),
  };
};

const processDcVouchers = async ({
  startDate,
  endDate,
  reqStore,
  rateMap,
  discountMap,
  nameToId,
  finishedGoodsAccount,
  costOfSalesAccount,
}) => {
  // Remove stale DCV for DCs in range that are no longer Invoiced
  // (e.g. old Deliverd-run vouchers) so GL does not double-count.
  const rangeMatch = {
    ...dayRange("DCDate", startDate, endDate),
    ...storeFilter(reqStore),
  };
  const allRangeDcs = await findDocs(OrderDc, rangeMatch, { DCCode: 1 });
  const staleNumbers = allRangeDcs
    .map((dc) => (dc.DCCode ? `Dcv${dc.DCCode}` : ""))
    .filter(Boolean);
  if (staleNumbers.length) {
    const chunkSize = 400;
    for (let i = 0; i < staleNumbers.length; i += chunkSize) {
      const chunk = staleNumbers.slice(i, i + chunkSize);
      await Voucher.deleteMany({
        VoucherNumber: mongoose.trusted({ $in: chunk }),
      });
    }
  }

  const dcMatch = {
    ...dayRange("DCDate", startDate, endDate),
    PostStatus: dcCostingStatuses,
    ...storeFilter(reqStore),
  };

  const dcInvoices = await findDocs(OrderDc, dcMatch, {
    DCCode: 1,
    DCDate: 1,
    Store: 1,
    DCData: 1,
  });

  const bulkItems = [];
  const results = [];
  let errorCount = 0;

  for (const dc of dcInvoices) {
    try {
      let totalCost = 0;
      for (const item of dc.DCData || []) {
        const boxes =
          Number(item.DeliveredBox) ||
          Number(item.totalBox) ||
          Number(item.box) ||
          0;
        const line = buildVoucherLine(
          item.product,
          boxes,
          rateMap,
          dc.Store,
          discountMap,
          nameToId,
        );
        totalCost += line.cost;
      }
      totalCost = Number(Number(totalCost).toFixed(4));

      const voucherNumber = `Dcv${dc.DCCode}`;
      bulkItems.push({
        deleteNumbers: [voucherNumber],
        doc: {
          VoucherType: "DCV",
          VoucherNumber: voucherNumber,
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
        },
      });
      results.push({
        dcCode: dc.DCCode,
        date: dc.DCDate,
        store: dc.Store,
        newTotalCost: totalCost,
      });
    } catch (err) {
      errorCount += 1;
      results.push({
        dcCode: dc.DCCode,
        error: err?.message || String(err),
      });
    }
  }

  if (bulkItems.length) {
    await bulkReplaceVouchers(Voucher, bulkItems);
  }

  return {
    dcInvoices,
    successCount: bulkItems.length,
    errorCount,
    results: capResults(results),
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
      return " No Invoiced DCs found in this range (For Distributor costs only Invoiced delivery challans).";
    }
    return "";
  }
  if (diagnostics.salesPosted > 0) return "";
  if (diagnostics.distributorInRange > 0) {
    return ` Found 0 posted Sales Invoices, but ${diagnostics.distributorInRange} distributor invoice(s) in range — tick For Distributor to cost Invoiced DCs (DCV).`;
  }
  if (diagnostics.salesInRange > 0) {
    return ` Found ${diagnostics.salesInRange} Sales Invoice(s) in range but none posted — post them first.`;
  }
  return " No posted Sales Invoices in this date/store range.";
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
  const reqStore = toObjectIdOrString(Store);
  const distributor = isDistributorFlag(Distributor);
  const { finishedGoodsAccount, costOfSalesAccount } =
    await resolveCostingAccounts();
  const { discountMap, nameToId } = await buildProductMaps(Sku);
  // PurchaseDiscountPer only when For Distributor is ticked (DCV / distributor RSO).
  const effectiveDiscountMap = distributor ? discountMap : {};

  const voucherOpts = {
    startDate: asDay(startDate),
    endDate: asDay(endDate),
    reqStore,
    rateMap,
    discountMap: effectiveDiscountMap,
    nameToId,
    finishedGoodsAccount,
    costOfSalesAccount,
  };

  let coSuccessCount = 0;
  let coErrorCount = 0;
  let coResults = [];
  let salesInvoices = [];
  let corSuccessCount = 0;
  let corErrorCount = 0;
  let corResults = [];
  let dcSuccessCount = 0;
  let dcErrorCount = 0;
  let dcResults = [];
  let dcInvoices = [];

  if (!distributor) {
    const coProcessed = await processCoVouchers(voucherOpts);
    coSuccessCount = coProcessed.successCount;
    coErrorCount = coProcessed.errorCount;
    coResults = coProcessed.results;
    salesInvoices = coProcessed.salesInvoices;

    const corProcessed = await processReturnCostVouchers(voucherOpts);
    corSuccessCount = corProcessed.successCount;
    corErrorCount = corProcessed.errorCount;
    corResults = corProcessed.results;
  } else {
    // Invoiced DCs → DCV; also rebuild RSO so GL net matches dump (dump nets returns).
    const dcProcessed = await processDcVouchers(voucherOpts);
    dcSuccessCount = dcProcessed.successCount;
    dcErrorCount = dcProcessed.errorCount;
    dcResults = dcProcessed.results;
    dcInvoices = dcProcessed.dcInvoices;

    const corProcessed = await processReturnCostVouchers(voucherOpts);
    corSuccessCount = corProcessed.successCount;
    corErrorCount = corProcessed.errorCount;
    corResults = corProcessed.results;
  }

  const empty = distributor
    ? dcSuccessCount === 0 && corSuccessCount === 0
    : coSuccessCount === 0 && corSuccessCount === 0;

  let diagnostics;
  if (empty) {
    diagnostics = await collectMatchDiagnostics({
      startDate,
      endDate,
      reqStore,
    });
  }

  let message = distributor
    ? `Costing recalculation completed. DC Vouchers: ${dcSuccessCount}, RSO Vouchers: ${corSuccessCount} updated.`
    : `Costing recalculation completed. Co Vouchers: ${coSuccessCount}, RSO Vouchers: ${corSuccessCount} updated.`;

  if (empty) message += buildEmptyHint(diagnostics, distributor);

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
      totalSalesInvoices: salesInvoices.length,
      totalDCs: dcInvoices.length,
      successCount: coSuccessCount,
      errorCount: coErrorCount,
      corSuccessCount,
      corErrorCount,
      dcSuccessCount,
      dcErrorCount,
      ...(diagnostics ? { matchDiagnostics: diagnostics } : {}),
      ...(rateDataUsed != null ? { rateDataUsed } : {}),
      results: coResults,
      corResults,
      dcResults,
    },
  };
};

export const recalculateService = async (body = {}) => {
  const startDate = asDay(body.startDate);
  const endDate = asDay(body.endDate);
  const Store = toObjectIdOrString(body.Store);
  const { fyStart, fyEnd, openingMap, rateMap } = await buildServerRateMap({
    endDate,
    store: Store,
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
};

export const recalculateWithRatesService = async (body = {}) => {
  const rateData = Array.isArray(body.rateData) ? body.rateData : [];
  if (!rateData.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "No rate data provided. Please load Avg Rate Report first.",
    );
  }

  const startDate = asDay(body.startDate);
  const endDate = asDay(body.endDate);
  const Store = toObjectIdOrString(body.Store);
  const rateMap = rateMapFromAvgRateData(rateData);

  const result = await runVoucherRebuild({
    startDate,
    endDate,
    Store,
    Distributor: body.Distributor,
    rateMap,
    rateDataUsed: rateData.length,
  });

  const prefix = isDistributorFlag(body.Distributor)
    ? `Costing recalculation completed (from Avg Rates). DC Vouchers: ${result.data.dcSuccessCount}, RSO Vouchers: ${result.data.corSuccessCount} updated.`
    : `Costing recalculation completed (from Avg Rates). Co Vouchers: ${result.data.successCount}, RSO Vouchers: ${result.data.corSuccessCount} updated.`;

  const hintIdx = result.message.indexOf(" Found ");
  const noIdx = result.message.indexOf(" No ");
  let hint = "";
  if (hintIdx >= 0) hint = result.message.slice(hintIdx);
  else if (noIdx >= 0) hint = result.message.slice(noIdx);
  result.message = prefix + hint;

  return result;
};
