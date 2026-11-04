import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { getNextCode } from "../../../utils/nextCode.js";
import {
  buildStockDecrement,
  buildStockUpsert,
  calcTotalBoxes,
  hasValidPacking,
  isRcPosted,
} from "../../../utils/stock.js";
import {
  assertSalesFlowRefUnique,
  assertSalesFlowRefsUniqueInList,
} from "../../../utils/salesFlowRef.js";
import { productIdFromRow as productIdOf } from "../../../utils/objectId.js";
import { buildSalesVoucherNumber } from "../../../utils/voucherCode.js";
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

// SalesData: stock qty = totalBox
const minusStockLine = async ({ row, product, Store, Location }, session) => {
  if (!hasValidPacking(product)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcProductPackingInvalid}: ${product.ProductName}`,
    );
  }

  const calc = calcTotalBoxes(row, product);
  if (calc.totalBoxes <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Invalid quantity for product ${product.ProductName}`,
    );
  }

  const existing = await salesInvoiceRepository.findStock(
    { Product: product._id, ProductName: product.ProductName, Store, Location },
    session,
  );
  const available = Number(existing?.TotalQuantity) || 0;

  if (!existing || available < calc.totalBoxes) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcStockNotAvailable}: ${product.ProductName}. Required: ${calc.totalBoxes} boxes, Available: ${available}`,
    );
  }

  const result = buildStockDecrement({ row, product, existing });
  if (!result.ok) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcStockNotAvailable}: ${product.ProductName}`,
    );
  }

  await salesInvoiceRepository.updateStockById(
    result._id,
    result.data,
    session,
  );
};

const addStockLine = async ({ row, product, Store, Location }, session) => {
  if (!hasValidPacking(product)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcProductPackingInvalid}: ${product.ProductName}`,
    );
  }

  const calc = calcTotalBoxes(row, product);
  if (calc.totalBoxes <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Invalid quantity for product ${product.ProductName}`,
    );
  }

  const existing = await salesInvoiceRepository.findStock(
    { Product: product._id, ProductName: product.ProductName, Store, Location },
    session,
  );
  const result = buildStockUpsert({ row, product, Store, Location, existing });

  if (result.create) {
    await salesInvoiceRepository.createStock(result.data, session);
    return;
  }

  await salesInvoiceRepository.updateStockById(
    result._id,
    result.data,
    session,
  );
};

const minusSalesStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    await minusStockLine({ row, product, Store, Location }, session);
  }
};

const restoreSalesStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    await addStockLine({ row, product, Store, Location }, session);
  }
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

const buildInvoiceDoc = async ({ data, userId, salesInvoiceCode, session }) => {
  await assertClientAndOrderBooker(data);

  const productMap = await loadProductMap(data.SalesData);
  await minusSalesStock(
    data.SalesData,
    data.Store,
    data.Location,
    productMap,
    session,
  );

  return {
    ...data,
    SalesInvoice: salesInvoiceCode,
    PostStatus: false,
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
        session,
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
          session,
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
  if (
    fields.SalesFlowRef !== undefined &&
    String(fields.SalesFlowRef).trim() !== String(existing.SalesFlowRef || "").trim()
  ) {
    await assertSalesFlowRefUnique(fields.SalesFlowRef, {
      excludeId: salesInvoiceId,
    });
  }

  const oldProductMap = await loadProductMap(existing.SalesData || []);
  const newProductMap = await loadProductMap(fields.SalesData);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // pehle purana stock wapas, phir naya minus
      await restoreSalesStock(
        existing.SalesData || [],
        existing.Store,
        existing.Location,
        oldProductMap,
        session,
      );
      await minusSalesStock(
        fields.SalesData,
        fields.Store,
        fields.Location,
        newProductMap,
        session,
      );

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
          TotalAmount: fields.TotalAmount,
          RecivedAmount: fields.RecivedAmount,
          RemainingAmount: fields.RemainingAmount,
          PaymentDetail: fields.PaymentDetail,
          TTS: fields.TTS,
          Shortage: fields.Shortage,
          Remarks: fields.Remarks,
          PostStatus: false,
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

export const salesInvoiceDetailService = async (salesInvoiceId) => {
  const invoice =
    await salesInvoiceRepository.findDetailedById(salesInvoiceId);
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

const postOneSalesInvoice = async ({ item, userId, closeMonths, session }) => {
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

  const VoucherNumber = buildSalesVoucherNumber(invoice.SalesInvoice);
  const VoucherDate =
    String(item.VoucherDate ?? "").trim() || invoice.SalesInvoiceDate;

  await salesInvoiceRepository.createVoucher(
    {
      VoucherType: item.VoucherType || "SL",
      VoucherNumber,
      VoucherDate,
      Ref: invoice.SalesInvoice,
      VoucharData: item.VoucharData,
      VoucherMainAccount: item.VoucherMainAccount,
      TotalDebit: item.TotalDebit,
      TotalCredit: item.TotalCredit,
      Remarks: item.Remarks,
      status: item.status || "Post",
      createdBy: userId,
    },
    session,
  );

  await salesInvoiceRepository.updateById(
    invoice._id,
    {
      PostStatus: true,
      VoucherRef: VoucherNumber,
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

  await salesInvoiceRepository.deleteVoucherByNumber(VoucherNumber, session);
  // $unset VoucherRef (do not set null) — unique sparse index rejects multiple nulls
  await salesInvoiceRepository.updateById(
    invoice._id,
    {
      $set: { PostStatus: false },
      $unset: { VoucherRef: "" },
    },
    session,
  );

  return invoice._id;
};

export const postSalesInvoiceService = async (data, userId) => {
  const closeMonths = await salesInvoiceRepository.findUserCloseMonths(userId);
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await postOneSalesInvoice({
        item: data,
        userId,
        closeMonths,
        session,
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

export const bulkPostSalesInvoiceService = async (data, userId) => {
  const closeMonths = await salesInvoiceRepository.findUserCloseMonths(userId);
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const item of data.salesInvoices) {
        const id = await postOneSalesInvoice({
          item,
          userId,
          closeMonths,
          session,
        });
        ids.push(id);
      }
    });
    return await salesInvoiceRepository.findDetailedByIds(ids);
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

export const bulkUnpostSalesInvoiceService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const salesInvoiceId of data.salesInvoiceIds) {
        const id = await unpostOneSalesInvoice({ salesInvoiceId, session });
        ids.push(id);
      }
    });
    return await salesInvoiceRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};
