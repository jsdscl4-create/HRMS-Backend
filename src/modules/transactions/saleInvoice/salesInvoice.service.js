import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { getNextCode } from "../../../utils/nextCode.js";
import { isRcPosted } from "../../../utils/stock.js";
import {
  addStockForLines,
  reduceStockForLines,
} from "../../../utils/stockApply.js";
import {
  assertSalesFlowRefUnique,
  assertSalesFlowRefsUniqueInList,
} from "../../../utils/salesFlowRef.js";
import { productIdFromRow as productIdOf } from "../../../utils/objectId.js";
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

  if (data.OrderBooker) {
    const orderBooker = await salesInvoiceRepository.findOrderBookerById(
      data.OrderBooker,
    );
    if (!orderBooker) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.orderBookerNotFound);
    }
  }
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

  let rateMap = {};
  try {
    const built = await buildServerRateMap({ endDate });
    rateMap = built?.rateMap || {};
  } catch (error) {
    const missingOpening =
      error instanceof AppError &&
      /Opening Inventory/i.test(String(error.message || ""));
    if (!missingOpening) throw error;
  }

  rateCache?.set(endDate, rateMap);
  return rateMap;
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

const buildInvoiceDoc = async ({ data, userId, salesInvoiceCode }) => {
  await assertClientAndOrderBooker(data);
  // Products must exist in Sku. Stock / location qty checked on Post SI only.
  await loadProductMap(data.SalesData);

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
    PostStatus: false,
    StockDeducted: false,
    createdBy: userId,
  };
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

export const bulkCreateSalesInvoiceService = async (data, userId) => {
  const { salesInvoices } = data;
  assertSalesFlowRefsUniqueInList(
    salesInvoices.map((r) => r.SalesFlowRef),
  );
  for (const row of salesInvoices) {
    await assertSalesFlowRefUnique(row.SalesFlowRef);
  }

  const clientIds = [...new Set(salesInvoices.map((r) => String(r.Client)))];
  const clients = await salesInvoiceRepository.findCustomersByIds(clientIds);
  if (clients.length !== clientIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  }

  const session = await mongoose.startSession();
  try {
    let createdIds = [];
    await session.withTransaction(async () => {
      let lastCode =
        await salesInvoiceRepository.findLastSalesInvoiceCode(session);
      const docs = [];

      for (const item of salesInvoices) {
        lastCode = getNextCode(lastCode);
        const doc = await buildInvoiceDoc({
          data: item,
          userId,
          salesInvoiceCode: lastCode,
        });
        docs.push(doc);
      }

      const created = await salesInvoiceRepository.createMany(docs, session);
      createdIds = created.map((d) => d._id);
    });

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
  } finally {
    session.endSession();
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
          PaymentDetail: fields.PaymentDetail,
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
  return await salesInvoiceRepository.findOptions(
    allowed.has(status) ? status : "all",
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
  const invoice =
    await salesInvoiceRepository.findBySalesInvoiceNumber(invoiceNumber);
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

  const rateMap = await loadSalesCostRateMap(
    invoice.SalesInvoiceDate,
    rateCache,
  );
  const costVoucher = buildSalesInvoiceCostVoucher(invoice, adminDoc, rateMap);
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

  return invoice._id;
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
    let id;
    await session.withTransaction(async () => {
      id = await postOneSalesInvoice({
        item: data,
        userId,
        closeMonths,
        session,
        admin,
        rateCache,
      });
    });
    return await salesInvoiceRepository.findDetailedById(id);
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
    if (row?.available != null) bits.push(`Available: ${row.available}`);
    const store = row?.storeName || row?.store;
    if (store) bits.push(`Store: ${store}`);
    const location = row?.locationName || row?.location;
    if (location) bits.push(`Location: ${location}`);
    return bits.filter(Boolean).join(" — ");
  });

  return parts.filter(Boolean).join(" | ") || reason;
};

const buildSkippedPostRow = async (item, error) => {
  let salesInvoice = "";
  let salesFlowRef = "";
  try {
    const invoice = await salesInvoiceRepository.findById(item?.salesInvoiceId);
    salesInvoice = invoice?.SalesInvoice || "";
    salesFlowRef = invoice?.SalesFlowRef || "";
  } catch {
    /* ignore lookup errors for export row */
  }
  return {
    salesInvoiceId: item?.salesInvoiceId,
    salesInvoice,
    salesFlowRef,
    reason: bulkSkipReason(error),
    issue: formatBulkSkipIssue(error),
    ...(Array.isArray(error?.details) && error.details.length
      ? { details: error.details }
      : {}),
  };
};

/**
 * Post each invoice in its own transaction. Failures (e.g. insufficient
 * stock) are skipped; successful posts are kept. One FE bulk call.
 */
export const bulkPostSalesInvoiceService = async (data, userId) => {
  const closeMonths = await salesInvoiceRepository.findUserCloseMonths(userId);
  const admin = await loadAdministrativeStrict();
  const rateCache = new Map();
  const postedIds = [];
  const skipped = [];
  const session = await mongoose.startSession();

  try {
    for (const item of data.salesInvoices || []) {
      try {
        let id;
        await session.withTransaction(async () => {
          id = await postOneSalesInvoice({
            item,
            userId,
            closeMonths,
            session,
            admin,
            rateCache,
          });
        });
        postedIds.push(id);
      } catch (error) {
        skipped.push(await buildSkippedPostRow(item, error));
      }
    }
  } finally {
    session.endSession();
  }

  if (!postedIds.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceBulkPostAllFailed,
      { skipped },
    );
  }

  const posted = await salesInvoiceRepository.findDetailedByIds(postedIds);
  return {
    posted,
    skipped,
    postedCount: postedIds.length,
    skippedCount: skipped.length,
  };
};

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
export const bulkUnpostSalesInvoiceService = async (data) => {
  const unpostedIds = [];
  const skipped = [];
  const session = await mongoose.startSession();

  try {
    for (const salesInvoiceId of data.salesInvoiceIds || []) {
      try {
        let id;
        await session.withTransaction(async () => {
          id = await unpostOneSalesInvoice({ salesInvoiceId, session });
        });
        unpostedIds.push(id);
      } catch (error) {
        skipped.push({
          salesInvoiceId,
          reason: bulkSkipReason(error),
        });
      }
    }
  } finally {
    session.endSession();
  }

  if (!unpostedIds.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceBulkUnpostAllFailed,
      { skipped },
    );
  }

  const unposted = await salesInvoiceRepository.findDetailedByIds(unpostedIds);
  return {
    unposted,
    skipped,
    unpostedCount: unpostedIds.length,
    skippedCount: skipped.length,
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
