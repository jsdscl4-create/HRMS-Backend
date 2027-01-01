import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { addDays, toKarachiYmd } from "../../../utils/date.js";
import { getNextCode } from "../../../utils/nextCode.js";
import { calcTotalBoxes, isRcPosted } from "../../../utils/stock.js";
import StockModal from "../../../model/stock.model.js";
import { balanceKeyFilter } from "../../../utils/stockEngine.js";
import { stockFlowReportService } from "../../reports/stockReports/stockFlow/stockFlow.service.js";
import { distributorStockFlowReportService } from "../../reports/stockReports/distributorStockFlow/distributorStockFlow.service.js";
import {
  addStockForLines,
  reduceStockForLines,
} from "../../../utils/stockApply.js";
import {
  assertSalesFlowRefUnique,
  assertSalesFlowRefsUnique,
  assertSalesFlowRefsUniqueInList,
} from "../../../utils/salesFlowRef.js";
import { idOf, productIdFromRow as productIdOf } from "../../../utils/objectId.js";
import { loadAdministrativeStrict } from "../../../utils/assertAdminVoucherAccounts.js";
import { buildSalesInvoiceVoucher } from "../../../utils/buildSalesInvoiceVoucher.js";
import {
  buildSalesCostVoucherNumber,
  buildSalesVoucherNumber,
} from "../../../utils/voucherCode.js";
import { buildSalesInvoiceCostVoucher } from "../../../utils/buildSalesInvoiceCostVoucher.js";
import { buildServerRateMap } from "../../administrative/costing/costing.service.js";
import { SalesInvoiceRepository } from "./salesInvoice.repository.js";

const salesInvoiceRepository = new SalesInvoiceRepository();

const loadProductMap = async (rows) => {
  const productIds = [...new Set(rows.map(productIdOf).filter(Boolean))];
  const products = await salesInvoiceRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

const minusSalesStock = async (rows, Store, Location, productMap, session) => {
  await reduceStockForLines(rows, productMap, { Store, Location }, {
    session,
    productIdFromRow: productIdOf,
  });
};

const restoreSalesStock = async (rows, Store, Location, productMap, session) => {
  await addStockForLines(rows, productMap, { Store, Location }, {
    session,
    productIdFromRow: productIdOf,
  });
};

const assertClientAndOrderBooker = async (data) => {
  const client = await salesInvoiceRepository.findCustomerById(data.Client);
  if (!client) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  }

  if (!String(data.OrderBooker || "").trim()) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.orderBookerRequired);
  }
  const orderBooker = await salesInvoiceRepository.findOrderBookerById(
    data.OrderBooker,
  );
  if (!orderBooker) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.orderBookerNotFound);
  }
};

/** Invoice month in Asia/Karachi: first day through last day. */
const invoiceMonthRange = (invoiceDate) => {
  const day = toKarachiYmd(invoiceDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.salesInvoiceDateInvalid);
  }
  const startDate = `${day.slice(0, 7)}-01`;
  const [year, month] = day.split("-").map(Number);
  const nextMonth =
    month === 12
      ? `${year + 1}-01-01`
      : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  return { startDate, endDate: addDays(nextMonth, -1) };
};

const qtyNumber = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** PCL stores are StockWithoutTax — same flag Stock Flow uses. */
const isPclStore = (store) =>
  store?.StockWithoutTax === true ||
  store?.StockWithoutTax === "true" ||
  store?.StockWithoutTax === 1;

/** Same product on more than one SalesData row — required boxes are summed. */
const groupSalesBoxes = (rows, productMap) => {
  const grouped = [];
  const indexByProduct = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const productId = productIdOf(row);
    const product = productMap.get(String(productId));
    const required = qtyNumber(calcTotalBoxes(row, product).totalBoxes);
    if (indexByProduct.has(productId)) {
      grouped[indexByProduct.get(productId)].required += required;
      continue;
    }
    indexByProduct.set(productId, grouped.length);
    grouped.push({
      productId,
      productName: product?.ProductName || productId,
      required,
    });
  }
  return grouped;
};

const readTotalProductQty = async (productId, Store, Location, session) => {
  const filter = balanceKeyFilter({
    ProductName: productId,
    Store,
    Location,
  });
  if (!filter) return 0;
  const existing = await StockModal.collection.findOne(
    filter,
    session ? { session } : {},
  );
  return qtyNumber(existing?.TotalQuantity);
};

const monthStockKey = (storeId, locationId, startDate, endDate) =>
  `${storeId}|${locationId}|${startDate}|${endDate}`;

const productKey = (productId) => {
  const text = String(productId || "").trim();
  return /^[a-fA-F0-9]{24}$/.test(text) ? text.toLowerCase() : text;
};

/** Same remaining formula as the report, but only for the requested products. */
const loadMonthRemainingMap = async ({
  storeId,
  locationId,
  startDate,
  endDate,
  pcl,
  productIds,
}) => {
  if (!Array.isArray(productIds) || !productIds.length) return new Map();
  const reportFilters = {
    startDate,
    endDate,
    storeIds: [storeId],
    locationId,
    damage: "Fresh",
    productIds,
    remainingOnly: true,
  };
  const report = pcl
    ? await distributorStockFlowReportService(reportFilters)
    : await stockFlowReportService(reportFilters);
  const remainingByProduct = new Map();
  for (const productId of productIds) remainingByProduct.set(productKey(productId), 0);
  for (const row of report?.rows || []) {
    if (String(row?.storeId || "") !== String(storeId)) continue;
    remainingByProduct.set(productKey(row.productId), qtyNumber(row.remainingBoxes));
  }
  return remainingByProduct;
};

/**
 * Bulk post reuses month remaining for the same store/location/month.
 * Missing products are loaded live. Remaining is reduced only after a
 * successful committed post. TotalProduct is always read live.
 */
const createMonthStockCache = () => {
  let key = "";
  let remaining = new Map();
  return {
    async remainingFor({ monthKey, productIds, load }) {
      if (key !== monthKey) {
        key = monthKey;
        remaining = new Map();
      }
      const missing = productIds.filter((id) => !remaining.has(productKey(id)));
      if (missing.length) {
        const loaded = await load(missing);
        for (const id of missing) {
          remaining.set(productKey(id), qtyNumber(loaded.get(productKey(id))));
        }
      }
      return remaining;
    },
    consume(monthKey, grouped) {
      if (key !== monthKey || !Array.isArray(grouped)) return;
      for (const item of grouped) {
        const id = productKey(item.productId);
        remaining.set(id, qtyNumber(remaining.get(id)) - qtyNumber(item.required));
      }
    },
  };
};

/**
 * Before TotalProduct is cut: month remaining (stock flow closing) and
 * TotalProduct qty must both cover the summed boxes. Any failure cuts nothing.
 */
const assertMonthStockForPost = async (
  invoice,
  productMap,
  session,
  monthStockCache,
) => {
  const grouped = groupSalesBoxes(invoice.SalesData || [], productMap);
  if (!grouped.length) return null;

  const storeId = idOf(invoice.Store);
  const locationId = idOf(invoice.Location);
  const { startDate, endDate } = invoiceMonthRange(invoice.SalesInvoiceDate);
  const store = await salesInvoiceRepository.findStoreById(storeId);
  const pcl = isPclStore(store);
  const monthKey = monthStockKey(storeId, locationId, startDate, endDate);
  const productIds = grouped.map((item) => productKey(item.productId));
  const load = (ids) =>
    loadMonthRemainingMap({
      storeId,
      locationId,
      startDate,
      endDate,
      pcl,
      productIds: ids,
    });
  const remainingByProduct = monthStockCache
    ? await monthStockCache.remainingFor({ monthKey, productIds, load })
    : await load(productIds);

  const details = [];
  for (const item of grouped) {
    const monthRemaining = remainingByProduct.has(productKey(item.productId))
      ? remainingByProduct.get(productKey(item.productId))
      : 0;
    const totalProductQty = await readTotalProductQty(
      item.productId,
      storeId,
      locationId,
      session,
    );
    if (monthRemaining >= item.required && totalProductQty >= item.required) {
      continue;
    }
    details.push({
      productId: item.productId,
      productName: item.productName,
      required: item.required,
      monthRemaining,
      totalProductQty,
    });
  }

  if (details.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.insufficientMonthStock,
      { details },
    );
  }

  return { grouped, monthKey };
};

/** Store / Location must exist before stock is touched (Post SI). */
const assertStoreAndLocation = async (data) => {
  const store = await salesInvoiceRepository.findStoreById(data.Store);
  if (!store) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.storeNotFound);
  }
  const location = await salesInvoiceRepository.findLocationById(data.Location);
  if (!location) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.locationNotFound);
  }
};

/**
 * Legacy invoices (field missing) already deducted stock on create.
 * New drafts set StockDeducted: false — stock only on Post.
 */
const stockAlreadyHeld = (invoice) => invoice?.StockDeducted !== false;

/** Invoice Net Amount / receivable — whole rupees (matches Sundry Debtor). */
const roundInvoiceNet = (value) => Math.round(Number(value) || 0);

const asDay = (value) => String(value || "").trim().slice(0, 10);

/** Avg rates as of the invoice date. Missing opening inventory → zero cost, voucher still created. */
const loadSalesCostRateMap = async (invoiceDate, rateCache) => {
  const endDate = asDay(invoiceDate);
  if (rateCache?.has(endDate)) return rateCache.get(endDate);

  let rates = { rateMap: {}, tpMap: {} };
  try {
    const built = await buildServerRateMap({ endDate });
    rates = {
      rateMap: built?.rateMap || {},
      tpMap: built?.tpMap || {},
    };
  } catch (error) {
    const missingOpening =
      error instanceof AppError &&
      /Opening Inventory/i.test(String(error.message || ""));
    if (!missingOpening) throw error;
  }

  rateCache?.set(endDate, rates);
  return rates;
};

const deleteSalesInvoiceCostVouchers = async (salesInvoice, session) => {
  const code = String(salesInvoice ?? "").trim();
  if (!code) return;
  for (const number of [
    buildSalesCostVoucherNumber(code),
    `CO${code}`,
  ]) {
    await salesInvoiceRepository.deleteVoucherByNumber(number, session);
  }
};

const toInvoiceDoc = ({ data, userId, salesInvoiceCode }) => {
  const totalAmount = roundInvoiceNet(data?.TotalAmount);
  const received = Number(data?.RecivedAmount) || 0;
  return {
    ...data,
    TotalAmount: totalAmount,
    RemainingAmount: Math.max(
      roundInvoiceNet(data?.RemainingAmount ?? totalAmount - received),
      0,
    ),
    SalesInvoice: salesInvoiceCode,
    PaymentDetail: [],
    PostStatus: false,
    StockDeducted: false,
    createdBy: userId,
  };
};

const buildInvoiceDoc = async ({ data, userId, salesInvoiceCode }) => {
  await assertClientAndOrderBooker(data);
  // Products must exist in Sku. Stock / location qty checked on Post SI only.
  await loadProductMap(data.SalesData);
  return toInvoiceDoc({ data, userId, salesInvoiceCode });
};

export const createSalesInvoiceService = async (data, userId) => {
  await assertSalesFlowRefUnique(data.SalesFlowRef);
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastCode =
        await salesInvoiceRepository.findLastSalesInvoiceCode(session);
      const SalesInvoice = getNextCode(lastCode);
      const doc = await buildInvoiceDoc({
        data,
        userId,
        salesInvoiceCode: SalesInvoice,
      });
      created = await salesInvoiceRepository.create(doc, userId, session);
    });

    return await salesInvoiceRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

const BULK_SI_CHUNK = 50;

export const bulkCreateSalesInvoiceService = async (data, userId) => {
  const { salesInvoices } = data;
  const refs = salesInvoices.map((r) => r.SalesFlowRef);
  assertSalesFlowRefsUniqueInList(refs);
  await assertSalesFlowRefsUnique(refs);

  const clientIds = [...new Set(salesInvoices.map((r) => String(r.Client)))];
  const clients = await salesInvoiceRepository.findCustomersByIds(clientIds);
  if (clients.length !== clientIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  }

  const missingOrderBooker = salesInvoices.some(
    (row) => !String(row.OrderBooker || "").trim(),
  );
  if (missingOrderBooker) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.orderBookerRequired);
  }

  const orderBookerIds = [
    ...new Set(salesInvoices.map((r) => String(r.OrderBooker || "").trim())),
  ];
  for (const orderBookerId of orderBookerIds) {
    const orderBooker =
      await salesInvoiceRepository.findOrderBookerById(orderBookerId);
    if (!orderBooker) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.orderBookerNotFound);
    }
  }

  const allLines = salesInvoices.flatMap((row) =>
    Array.isArray(row.SalesData) ? row.SalesData : [],
  );
  await loadProductMap(allLines);

  const createdIds = [];
  try {
    // Chunked transactions: large uploads stay under Mongo's 60s txn lifetime.
    for (let i = 0; i < salesInvoices.length; i += BULK_SI_CHUNK) {
      const chunk = salesInvoices.slice(i, i + BULK_SI_CHUNK);
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          let lastCode =
            await salesInvoiceRepository.findLastSalesInvoiceCode(session);
          const docs = chunk.map((item) => {
            lastCode = getNextCode(lastCode);
            return toInvoiceDoc({
              data: item,
              userId,
              salesInvoiceCode: lastCode,
            });
          });
          const created = await salesInvoiceRepository.createMany(
            docs,
            session,
          );
          createdIds.push(...created.map((d) => d._id));
        });
      } finally {
        session.endSession();
      }
    }

    return await salesInvoiceRepository.findDetailedByIds(createdIds);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceAlreadyExists,
      );
    }
    throw error;
  }
};

export const updateSalesInvoiceService = async (data) => {
  const { salesInvoiceId, ...fields } = data;
  const existing = await salesInvoiceRepository.findById(salesInvoiceId);
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.salesInvoiceNotFound);
  }
  if (isRcPosted(existing.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceCannotUpdatePosted,
    );
  }

  await assertClientAndOrderBooker(fields);
  await loadProductMap(fields.SalesData);
  if (
    fields.SalesFlowRef !== undefined &&
    String(fields.SalesFlowRef).trim() !== String(existing.SalesFlowRef || "").trim()
  ) {
    await assertSalesFlowRefUnique(fields.SalesFlowRef, {
      excludeId: salesInvoiceId,
    });
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // Legacy drafts held stock at create — release so only Post SI deducts.
      if (stockAlreadyHeld(existing)) {
        const oldProductMap = await loadProductMap(existing.SalesData || []);
        await restoreSalesStock(
          existing.SalesData || [],
          existing.Store,
          existing.Location,
          oldProductMap,
          session,
        );
      }

      await salesInvoiceRepository.updateById(
        salesInvoiceId,
        {
          Client: fields.Client,
          OrderBooker: fields.OrderBooker,
          Store: fields.Store,
          Location: fields.Location,
          SalesInvoiceDate: fields.SalesInvoiceDate,
          SalesFlowRef: fields.SalesFlowRef,
          SalesData: fields.SalesData,
          TotalAmount: roundInvoiceNet(fields.TotalAmount),
          RecivedAmount: fields.RecivedAmount,
          RemainingAmount: Math.max(
            roundInvoiceNet(
              fields.RemainingAmount ??
                roundInvoiceNet(fields.TotalAmount) -
                  (Number(fields.RecivedAmount) || 0),
            ),
            0,
          ),
          TTS: fields.TTS,
          Shortage: fields.Shortage,
          Remarks: fields.Remarks,
          PostStatus: false,
          StockDeducted: false,
        },
        session,
      );
    });

    return await salesInvoiceRepository.findDetailedById(salesInvoiceId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const salesInvoiceListService = async (query = {}) => {
  const pageRaw = query.page;
  const limitRaw = query.limit;
  const hasPaging =
    pageRaw !== undefined &&
    pageRaw !== null &&
    String(pageRaw).trim() !== "" &&
    limitRaw !== undefined &&
    limitRaw !== null &&
    String(limitRaw).trim() !== "";

  // No page/limit → full list (payment receipt, JV, adjust, etc.)
  if (!hasPaging) {
    return await salesInvoiceRepository.findAll();
  }

  return await salesInvoiceRepository.findPage({
    page: pageRaw,
    limit: limitRaw,
    search: query.search,
    status: String(query.status || "").trim().toLowerCase(),
  });
};

export const salesInvoiceOptionsService = async (query = {}) => {
  const status = String(query.status || "all").trim().toLowerCase();
  const allowed = new Set(["draft", "posted", "all"]);
  const limit = Math.min(Math.max(Number(query.limit) || 0, 0), 100);
  return await salesInvoiceRepository.findOptions(
    allowed.has(status) ? status : "all",
    { search: query.search, limit },
  );
};

export const salesInvoiceByIdsService = async (ids) => {
  const list = Array.isArray(ids) ? ids : [];
  return await salesInvoiceRepository.findDetailedByIds(list);
};

export const salesInvoiceRemainingByRefsService = async (refs) => {
  const list = Array.isArray(refs) ? refs : [];
  return await salesInvoiceRepository.findRemainingByRefs(list);
};

export const salesInvoiceOpenByClientService = async (query = {}) => {
  const clientId = String(query.clientId || query.Client || "").trim();
  if (!clientId) return [];
  return await salesInvoiceRepository.findOpenByClient(clientId);
};

export const salesInvoiceOpenByClientsService = async (body = {}) => {
  const clientIds = Array.isArray(body.clientIds) ? body.clientIds : [];
  return await salesInvoiceRepository.findOpenByClients(clientIds);
};

export const salesInvoiceDetailService = async (salesInvoiceId) => {
  const raw = String(salesInvoiceId ?? "").trim();
  let invoice = await salesInvoiceRepository.findDetailedById(raw);
  // Report voucher links open /SalesInvoiceView/{SalesInvoice number}.
  if (!invoice && raw) {
    const byNumber =
      await salesInvoiceRepository.findBySalesInvoiceNumber(raw);
    if (byNumber?._id) {
      invoice = await salesInvoiceRepository.findDetailedById(byNumber._id);
    }
  }
  if (!invoice) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.salesInvoiceNotFound);
  }
  return invoice;
};

export const addSalesInvoiceRemarksService = async (data) => {
  const invoiceNumber = String(data.SalesInvoice ?? "").trim();
  const salesFlowRef = String(data.SalesFlowRef ?? "").trim();
  const invoice =
    (invoiceNumber
      ? await salesInvoiceRepository.findBySalesInvoiceNumber(invoiceNumber)
      : null) ||
    (salesFlowRef
      ? await salesInvoiceRepository.findBySalesFlowRef(salesFlowRef)
      : null) ||
    (invoiceNumber
      ? await salesInvoiceRepository.findBySalesFlowRef(invoiceNumber)
      : null);
  if (!invoice) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.salesInvoiceNotFound);
  }

  await salesInvoiceRepository.updateById(invoice._id, {
    Remarks: String(data.Remarks ?? "").trim(),
  });

  return await salesInvoiceRepository.findDetailedById(invoice._id);
};

const postOneSalesInvoice = async ({
  item,
  userId,
  closeMonths,
  session,
  admin,
  rateCache,
  monthStockCache,
}) => {
  const invoice = await salesInvoiceRepository.findById(
    item.salesInvoiceId,
    session,
  );
  if (!invoice) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.salesInvoiceNotFound);
  }
  if (isRcPosted(invoice.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceAlreadyPosted,
    );
  }
  if (isMonthClosed(invoice.SalesInvoiceDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }

  // Check before any post write. Local standalone Mongo does not roll a claim back.
  await assertStoreAndLocation(invoice);
  let postedStock = null;
  if (!stockAlreadyHeld(invoice)) {
    const productMap = await loadProductMap(invoice.SalesData || []);
    postedStock = await assertMonthStockForPost(
      invoice,
      productMap,
      session,
      monthStockCache,
    );
  }

  // Concurrent posts of the same invoice: the loser gets a write conflict or
  // no match here; abort rolls the claim back.
  if (!(await salesInvoiceRepository.claimForPost(invoice._id, session))) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceAlreadyPosted,
    );
  }

  const adminDoc = admin || (await loadAdministrativeStrict());
  // Persist whole-rupee Net before voucher so invoice + Sundry Debtor match.
  const roundedNet = roundInvoiceNet(invoice.TotalAmount);
  const received = Number(invoice.RecivedAmount) || 0;
  if (roundedNet !== Number(invoice.TotalAmount)) {
    invoice.TotalAmount = roundedNet;
    invoice.RemainingAmount = Math.max(roundedNet - received, 0);
  }
  const built = buildSalesInvoiceVoucher(invoice, adminDoc);

  // Stock + store/location validation only on Post SI (not on create/bulk).
  await assertStoreAndLocation(invoice);
  if (!stockAlreadyHeld(invoice)) {
    const productMap = await loadProductMap(invoice.SalesData || []);
    await minusSalesStock(
      invoice.SalesData || [],
      invoice.Store,
      invoice.Location,
      productMap,
      session,
    );
  }

  const VoucherNumber = buildSalesVoucherNumber(invoice.SalesInvoice);
  const VoucherDate =
    String(item.VoucherDate ?? "").trim() || invoice.SalesInvoiceDate;

  // Replace orphan voucher left from a failed/partial prior post (same SL# / Co#).
  await salesInvoiceRepository.deleteVoucherByNumber(VoucherNumber, session);
  await deleteSalesInvoiceCostVouchers(invoice.SalesInvoice, session);

  await salesInvoiceRepository.createVoucher(
    {
      VoucherType: item.VoucherType || "SL",
      VoucherNumber,
      VoucherDate,
      Ref: invoice.SalesInvoice,
      VoucharData: built.VoucharData,
      VoucherMainAccount: built.VoucherMainAccount,
      TotalDebit: built.TotalDebit,
      TotalCredit: built.TotalCredit,
      Remarks: built.Remarks || item.Remarks,
      status: item.status || "Post",
      createdBy: userId,
    },
    session,
  );

  const { rateMap, tpMap } = await loadSalesCostRateMap(
    invoice.SalesInvoiceDate,
    rateCache,
  );
  const costVoucher = buildSalesInvoiceCostVoucher(
    invoice,
    adminDoc,
    rateMap,
    {},
    tpMap,
  );
  await salesInvoiceRepository.createVoucher(
    {
      ...costVoucher,
      VoucherDate: costVoucher.VoucherDate || VoucherDate,
      status: item.status || "Post",
      createdBy: userId,
    },
    session,
  );

  await salesInvoiceRepository.updateById(
    invoice._id,
    {
      PostStatus: true,
      StockDeducted: true,
      VoucherRef: VoucherNumber,
      TotalAmount: roundedNet,
      RemainingAmount: Math.max(roundedNet - received, 0),
    },
    session,
  );

  return { id: invoice._id, postedStock };
};

const remainingAmountOf = (invoice) => {
  if (invoice?.RemainingAmount != null && invoice.RemainingAmount !== "") {
    return roundInvoiceNet(invoice.RemainingAmount);
  }
  return Math.max(
    roundInvoiceNet(invoice?.TotalAmount) -
      roundInvoiceNet(invoice?.RecivedAmount),
    0,
  );
};

const assertSalesInvoiceFullyOpenForUnpost = (invoice) => {
  const totalAmount = roundInvoiceNet(invoice?.TotalAmount);
  const remainingAmount = remainingAmountOf(invoice);
  if (remainingAmount !== totalAmount) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceCannotUnpostPartialPayment,
    );
  }
};

const unpostOneSalesInvoice = async ({ salesInvoiceId, session }) => {
  const invoice = await salesInvoiceRepository.findById(
    salesInvoiceId,
    session,
  );
  if (!invoice) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.salesInvoiceNotFound);
  }
  if (!isRcPosted(invoice.PostStatus)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.salesInvoiceNotPosted);
  }
  assertSalesInvoiceFullyOpenForUnpost(invoice);
  if (!(await salesInvoiceRepository.claimForUnpost(invoice._id, session))) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.salesInvoiceNotPosted);
  }

  const VoucherNumber =
    invoice.VoucherRef || buildSalesVoucherNumber(invoice.SalesInvoice);

  if (stockAlreadyHeld(invoice)) {
    const productMap = await loadProductMap(invoice.SalesData || []);
    await restoreSalesStock(
      invoice.SalesData || [],
      invoice.Store,
      invoice.Location,
      productMap,
      session,
    );
  }

  await salesInvoiceRepository.deleteVoucherByNumber(VoucherNumber, session);
  await deleteSalesInvoiceCostVouchers(invoice.SalesInvoice, session);
  // $unset VoucherRef (do not set null) — unique sparse index rejects multiple nulls
  await salesInvoiceRepository.updateById(
    invoice._id,
    {
      $set: { PostStatus: false, StockDeducted: false },
      $unset: { VoucherRef: "" },
    },
    session,
  );

  return invoice._id;
};

export const postSalesInvoiceService = async (data, userId) => {
  const closeMonths = await salesInvoiceRepository.findUserCloseMonths(userId);
  const admin = await loadAdministrativeStrict();
  const rateCache = new Map();
  const session = await mongoose.startSession();
  try {
    let posted;
    await session.withTransaction(async () => {
      posted = await postOneSalesInvoice({
        item: data,
        userId,
        closeMonths,
        session,
        admin,
        rateCache,
      });
    });
    return await salesInvoiceRepository.findDetailedById(posted.id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceVoucherExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

const bulkSkipReason = (error) => {
  if (error instanceof AppError) return error.message;
  if (error?.code === 11000) return labels.salesInvoiceVoucherExists;
  return error?.message || "Failed";
};

const formatBulkSkipIssue = (error) => {
  const reason = bulkSkipReason(error);
  const details = Array.isArray(error?.details) ? error.details : [];
  if (!details.length) return reason;

  const parts = details.map((row) => {
    const bits = [];
    if (row?.reason && row.reason !== reason) bits.push(String(row.reason));
    else if (!bits.length) bits.push(reason);
    const product = row?.productName || row?.product || row?.productId;
    if (product) bits.push(`Product: ${product}`);
    if (row?.required != null || row?.tryingToDeduct != null) {
      bits.push(`Required: ${row.required ?? row.tryingToDeduct}`);
    }
    if (row?.monthRemaining != null) {
      bits.push(`${labels.monthRemaining}: ${row.monthRemaining}`);
    }
    if (row?.totalProductQty != null) {
      bits.push(`${labels.totalProductQty}: ${row.totalProductQty}`);
    }
    if (row?.available != null) bits.push(`Available: ${row.available}`);
    const store = row?.storeName || row?.store;
    if (store) bits.push(`Store: ${store}`);
    const location = row?.locationName || row?.location;
    if (location) bits.push(`Location: ${location}`);
    return bits.filter(Boolean).join(" — ");
  });

  return parts.filter(Boolean).join(" | ") || reason;
};

const buildSkippedPostRow = (item, error) => ({
  salesInvoiceId: item?.salesInvoiceId,
  salesInvoice: "",
  salesFlowRef: "",
  reason: bulkSkipReason(error),
  issue: formatBulkSkipIssue(error),
  ...(Array.isArray(error?.details) && error.details.length
    ? { details: error.details }
    : {}),
});

const attachSkippedNumbers = async (skipped) => {
  if (!skipped.length) return skipped;
  let numberById = new Map();
  try {
    const rows = await salesInvoiceRepository.findNumbersByIds(
      skipped.map((row) => row.salesInvoiceId),
    );
    numberById = new Map(rows.map((row) => [String(row._id), row]));
  } catch {
    /* ignore lookup errors for export rows */
  }
  return skipped.map((row) => {
    const invoice = numberById.get(String(row.salesInvoiceId));
    return {
      ...row,
      salesInvoice: invoice?.SalesInvoice || "",
      salesFlowRef: invoice?.SalesFlowRef || "",
    };
  });
};

const isAlreadyPostedError = (error) =>
  error instanceof AppError &&
  error.message === labels.salesInvoiceAlreadyPosted;

/**
 * Post each invoice in its own transaction. Failures (e.g. insufficient
 * stock) are skipped; successful posts are kept. FE sends ≤50 ids per call.
 * Skipped rows carry `alreadyPosted` so a retried chunk is not double-counted.
 */
export const bulkPostSalesInvoiceService = async (data, userId) => {
  const closeMonths = await salesInvoiceRepository.findUserCloseMonths(userId);
  const admin = await loadAdministrativeStrict();
  const rateCache = new Map();
  const monthStockCache = createMonthStockCache();
  let postedCount = 0;
  const failed = [];
  const session = await mongoose.startSession();

  try {
    for (const item of data.salesInvoices || []) {
      try {
        let posted;
        await session.withTransaction(async () => {
          posted = await postOneSalesInvoice({
            item,
            userId,
            closeMonths,
            session,
            admin,
            rateCache,
            monthStockCache,
          });
        });
        // Decrement only after the transaction commits. A failed post cuts nothing.
        if (posted?.postedStock) {
          monthStockCache.consume(
            posted.postedStock.monthKey,
            posted.postedStock.grouped,
          );
        }
        postedCount += 1;
      } catch (error) {
        failed.push({
          ...buildSkippedPostRow(item, error),
          alreadyPosted: isAlreadyPostedError(error),
        });
      }
    }
  } finally {
    session.endSession();
  }

  const skipped = await attachSkippedNumbers(failed);
  if (!postedCount) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceBulkPostAllFailed,
      { skipped },
    );
  }

  const alreadyPostedCount = skipped.filter((row) => row.alreadyPosted).length;
  return {
    postedCount,
    skippedCount: skipped.length - alreadyPostedCount,
    alreadyPostedCount,
    skipped,
  };
};

export const salesInvoiceRangeBoundsService = async ({ status }) =>
  await salesInvoiceRepository.findRangeBounds(status);

export const salesInvoiceRangeIdsService = async ({ from, to, status }) =>
  await salesInvoiceRepository.findIdsInRange(from, to, status);

export const unpostSalesInvoiceService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await unpostOneSalesInvoice({
        salesInvoiceId: data.salesInvoiceId,
        session,
      });
    });
    return await salesInvoiceRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Unpost each invoice in its own transaction; skip failures, keep successes.
 */
/** Same chunk contract as bulk post; `alreadyPosted` here means already a draft. */
export const bulkUnpostSalesInvoiceService = async (data) => {
  let unpostedCount = 0;
  const failed = [];
  const session = await mongoose.startSession();

  try {
    for (const salesInvoiceId of data.salesInvoiceIds || []) {
      try {
        await session.withTransaction(async () => {
          await unpostOneSalesInvoice({ salesInvoiceId, session });
        });
        unpostedCount += 1;
      } catch (error) {
        failed.push({
          ...buildSkippedPostRow({ salesInvoiceId }, error),
          alreadyPosted:
            error instanceof AppError &&
            error.message === labels.salesInvoiceNotPosted,
        });
      }
    }
  } finally {
    session.endSession();
  }

  const skipped = await attachSkippedNumbers(failed);
  if (!unpostedCount) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceBulkUnpostAllFailed,
      { skipped },
    );
  }

  const alreadyDoneCount = skipped.filter((row) => row.alreadyPosted).length;
  return {
    unpostedCount,
    skippedCount: skipped.length - alreadyDoneCount,
    alreadyPostedCount: alreadyDoneCount,
    skipped,
  };
};

export const deleteSalesInvoiceService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const invoice = await salesInvoiceRepository.findById(
        data.salesInvoiceId,
        session,
      );
      if (!invoice) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.salesInvoiceNotFound);
      }
      if (isRcPosted(invoice.PostStatus)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.salesInvoiceCannotDeletePosted,
        );
      }

      // Draft only — stock / voucher never applied on create.
      await salesInvoiceRepository.deleteById(invoice._id, session);
      deletedId = invoice._id;
    });
    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};
