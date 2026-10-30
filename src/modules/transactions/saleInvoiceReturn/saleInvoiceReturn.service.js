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
import { normalizeVoucharData } from "../../../utils/voucherBalance.js";
import { buildSalesReturnVoucherNumber } from "../../../utils/voucherCode.js";
import { SalesInvoiceReturnRepository } from "./saleInvoiceReturn.repository.js";

const salesInvoiceReturnRepository = new SalesInvoiceReturnRepository();

const loadProductMap = async (rows) => {
  const productIds = [...new Set(rows.map(productIdOf).filter(Boolean))];
  const products =
    await salesInvoiceReturnRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

// return = stock PLUS (totalBox add)
const plusStockLine = async ({ row, product, Store, Location }, session) => {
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

  const existing = await salesInvoiceReturnRepository.findStock(
    { Product: product._id, ProductName: product.ProductName, Store, Location },
    session,
  );
  const result = buildStockUpsert({ row, product, Store, Location, existing });

  if (result.create) {
    await salesInvoiceReturnRepository.createStock(result.data, session);
    return;
  }

  await salesInvoiceReturnRepository.updateStockById(
    result._id,
    result.data,
    session,
  );
};

// update par purana return stock wapas minus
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

  const existing = await salesInvoiceReturnRepository.findStock(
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

  await salesInvoiceReturnRepository.updateStockById(
    result._id,
    result.data,
    session,
  );
};

const plusReturnStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    await plusStockLine({ row, product, Store, Location }, session);
  }
};

const minusReturnStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    await minusStockLine({ row, product, Store, Location }, session);
  }
};

const toIsDistributor = (value) =>
  value === true || value === "true" || value === 1 || value === "1";

const assertClientAndOrderBooker = async (data) => {
  const hasFlag =
    data.isDistributor !== undefined && data.isDistributor !== null;
  const resolved = await salesInvoiceReturnRepository.findClientById(
    data.Client,
    hasFlag ? toIsDistributor(data.isDistributor) : undefined,
  );
  if (!resolved?.client) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  }
  data.isDistributor = resolved.isDistributor;
  data.ClientModel = resolved.ClientModel;

  if (data.OrderBooker) {
    const orderBooker =
      await salesInvoiceReturnRepository.findOrderBookerById(data.OrderBooker);
    if (!orderBooker) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.orderBookerNotFound);
    }
  }
};

const buildReturnDoc = async ({
  data,
  userId,
  salesReturnNumber,
  session,
}) => {
  await assertClientAndOrderBooker(data);

  const productMap = await loadProductMap(data.SalesData);
  await plusReturnStock(
    data.SalesData,
    data.Store,
    data.Location,
    productMap,
    session,
  );

  return {
    ...data,
    SalesReturnNumber: salesReturnNumber,
    PostStatus: false,
    createdBy: userId,
  };
};

export const createSalesInvoiceReturnService = async (data, userId) => {
  await assertSalesFlowRefUnique(data.SalesFlowRef);
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastCode =
        await salesInvoiceReturnRepository.findLastSalesReturnNumber(session);
      const SalesReturnNumber = getNextCode(lastCode);
      const doc = await buildReturnDoc({
        data,
        userId,
        salesReturnNumber: SalesReturnNumber,
        session,
      });
      created = await salesInvoiceReturnRepository.create(doc, userId, session);
    });

    return await salesInvoiceReturnRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceReturnAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkCreateSalesInvoiceReturnService = async (data, userId) => {
  const { salesInvoiceReturns } = data;
  assertSalesFlowRefsUniqueInList(
    salesInvoiceReturns.map((r) => r.SalesFlowRef),
  );
  for (const row of salesInvoiceReturns) {
    await assertSalesFlowRefUnique(row.SalesFlowRef);
  }

  const clientIds = [
    ...new Set(salesInvoiceReturns.map((r) => String(r.Client))),
  ];
  const clients =
    await salesInvoiceReturnRepository.findClientsByIds(clientIds);
  if (clients.length !== clientIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  }

  const session = await mongoose.startSession();
  try {
    let createdIds = [];
    await session.withTransaction(async () => {
      let lastCode =
        await salesInvoiceReturnRepository.findLastSalesReturnNumber(session);
      const docs = [];

      for (const item of salesInvoiceReturns) {
        lastCode = getNextCode(lastCode);
        const doc = await buildReturnDoc({
          data: item,
          userId,
          salesReturnNumber: lastCode,
          session,
        });
        docs.push(doc);
      }

      const created = await salesInvoiceReturnRepository.createMany(
        docs,
        session,
      );
      createdIds = created.map((d) => d._id);
    });

    return await salesInvoiceReturnRepository.findDetailedByIds(createdIds);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceReturnAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateSalesInvoiceReturnService = async (data) => {
  const { salesInvoiceReturnId, ...fields } = data;
  const existing =
    await salesInvoiceReturnRepository.findById(salesInvoiceReturnId);
  if (!existing) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.salesInvoiceReturnNotFound,
    );
  }
  if (isRcPosted(existing.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceReturnCannotUpdatePosted,
    );
  }

  await assertClientAndOrderBooker(fields);
  if (
    fields.SalesFlowRef !== undefined &&
    String(fields.SalesFlowRef).trim() !==
      String(existing.SalesFlowRef || "").trim()
  ) {
    await assertSalesFlowRefUnique(fields.SalesFlowRef, {
      excludeId: salesInvoiceReturnId,
    });
  }

  const oldProductMap = await loadProductMap(existing.SalesData || []);
  const newProductMap = await loadProductMap(fields.SalesData);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // pehle purana stock minus, phir naya plus
      await minusReturnStock(
        existing.SalesData || [],
        existing.Store,
        existing.Location,
        oldProductMap,
        session,
      );
      await plusReturnStock(
        fields.SalesData,
        fields.Store,
        fields.Location,
        newProductMap,
        session,
      );

      await salesInvoiceReturnRepository.updateById(
        salesInvoiceReturnId,
        {
          Client: fields.Client,
          OrderBooker: fields.OrderBooker,
          Store: fields.Store,
          Location: fields.Location,
          SalesInvoiceReturnDate: fields.SalesInvoiceReturnDate,
          SalesFlowRef: fields.SalesFlowRef,
          SalesData: fields.SalesData,
          Condition: fields.Condition,
          PostStatus: false,
        },
        session,
      );
    });

    return await salesInvoiceReturnRepository.findDetailedById(
      salesInvoiceReturnId,
    );
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceReturnAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const salesInvoiceReturnListService = async () => {
  return await salesInvoiceReturnRepository.findAll();
};

export const salesInvoiceReturnDetailService = async (salesInvoiceReturnId) => {
  const doc =
    await salesInvoiceReturnRepository.findDetailedById(salesInvoiceReturnId);
  if (!doc) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.salesInvoiceReturnNotFound,
    );
  }
  // Legacy posted rows may lack VoucherRef; mirror unpost fallback for View Voucher.
  if (
    isRcPosted(doc.PostStatus) &&
    !String(doc.VoucherRef ?? "").trim() &&
    String(doc.SalesReturnNumber ?? "").trim()
  ) {
    doc.VoucherRef = buildSalesReturnVoucherNumber(doc.SalesReturnNumber);
  }
  return doc;
};

const postOneSalesInvoiceReturn = async ({
  item,
  userId,
  closeMonths,
  session,
}) => {
  const doc = await salesInvoiceReturnRepository.findById(
    item.salesInvoiceReturnId,
    session,
  );
  if (!doc) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.salesInvoiceReturnNotFound,
    );
  }
  if (isRcPosted(doc.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceReturnAlreadyPosted,
    );
  }
  if (isMonthClosed(doc.SalesInvoiceReturnDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }

  const VoucherNumber = buildSalesReturnVoucherNumber(doc.SalesReturnNumber);
  const VoucherDate =
    String(item.VoucherDate ?? "").trim() || doc.SalesInvoiceReturnDate;

  const balanced = normalizeVoucharData(item.VoucharData);
  if (!balanced.balanced) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.salesInvoiceReturnVoucherBalanceInvalid} (Debit: ${balanced.TotalDebit}, Credit: ${balanced.TotalCredit})`,
    );
  }

  await salesInvoiceReturnRepository.createVoucher(
    {
      VoucherType: item.VoucherType || "SR",
      VoucherNumber,
      VoucherDate,
      Ref: doc.SalesReturnNumber,
      VoucharData: balanced.VoucharData,
      VoucherMainAccount: item.VoucherMainAccount,
      TotalDebit: balanced.TotalDebit,
      TotalCredit: balanced.TotalCredit,
      Remarks: item.Remarks,
      status: item.status || "Post",
      createdBy: userId,
    },
    session,
  );

  await salesInvoiceReturnRepository.updateById(
    doc._id,
    {
      PostStatus: true,
      VoucherRef: VoucherNumber,
    },
    session,
  );

  return doc._id;
};

const unpostOneSalesInvoiceReturn = async ({
  salesInvoiceReturnId,
  session,
}) => {
  const doc = await salesInvoiceReturnRepository.findById(
    salesInvoiceReturnId,
    session,
  );
  if (!doc) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.salesInvoiceReturnNotFound,
    );
  }
  if (!isRcPosted(doc.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceReturnNotPosted,
    );
  }

  const VoucherNumber =
    doc.VoucherRef ||
    buildSalesReturnVoucherNumber(doc.SalesReturnNumber);

  await salesInvoiceReturnRepository.deleteVoucherByNumber(
    VoucherNumber,
    session,
  );
  // $unset VoucherRef (do not set null) — unique sparse index rejects multiple nulls
  await salesInvoiceReturnRepository.updateById(
    doc._id,
    {
      $set: { PostStatus: false },
      $unset: { VoucherRef: "" },
    },
    session,
  );

  return doc._id;
};

export const postSalesInvoiceReturnService = async (data, userId) => {
  const closeMonths =
    await salesInvoiceReturnRepository.findUserCloseMonths(userId);
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await postOneSalesInvoiceReturn({
        item: data,
        userId,
        closeMonths,
        session,
      });
    });
    return await salesInvoiceReturnRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceReturnVoucherExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkPostSalesInvoiceReturnService = async (data, userId) => {
  const closeMonths =
    await salesInvoiceReturnRepository.findUserCloseMonths(userId);
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const item of data.salesInvoiceReturns) {
        const id = await postOneSalesInvoiceReturn({
          item,
          userId,
          closeMonths,
          session,
        });
        ids.push(id);
      }
    });
    return await salesInvoiceReturnRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceReturnVoucherExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const unpostSalesInvoiceReturnService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await unpostOneSalesInvoiceReturn({
        salesInvoiceReturnId: data.salesInvoiceReturnId,
        session,
      });
    });
    return await salesInvoiceReturnRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkUnpostSalesInvoiceReturnService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const salesInvoiceReturnId of data.salesInvoiceReturnIds) {
        const id = await unpostOneSalesInvoiceReturn({
          salesInvoiceReturnId,
          session,
        });
        ids.push(id);
      }
    });
    return await salesInvoiceReturnRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteSalesInvoiceReturnService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const salesReturn = await salesInvoiceReturnRepository.findById(
        data.salesInvoiceReturnId,
        session,
      );
      if (!salesReturn) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.salesInvoiceReturnNotFound,
        );
      }
      if (isRcPosted(salesReturn.PostStatus)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.salesInvoiceReturnCannotDeletePosted,
        );
      }

      const productMap = await loadProductMap(salesReturn.SalesData || []);
      await minusReturnStock(
        salesReturn.SalesData || [],
        salesReturn.Store,
        salesReturn.Location,
        productMap,
        session,
      );
      await salesInvoiceReturnRepository.deleteById(salesReturn._id, session);
      deletedId = salesReturn._id;
    });
    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};
