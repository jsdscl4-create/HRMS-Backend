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
import { buildTransferInVoucherNumber } from "../../../utils/voucherCode.js";
import { TransferInRepository } from "./transferIn.repository.js";

const transferInRepository = new TransferInRepository();

const loadProductMap = async (rows) => {
  const productIds = [...new Set(rows.map(productIdOf).filter(Boolean))];
  const products = await transferInRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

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

  const existing = await transferInRepository.findStock(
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

  await transferInRepository.updateStockById(result._id, result.data, session);
};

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

  const existing = await transferInRepository.findStock(
    { Product: product._id, ProductName: product.ProductName, Store, Location },
    session,
  );
  const result = buildStockUpsert({ row, product, Store, Location, existing });

  if (result.create) {
    await transferInRepository.createStock(result.data, session);
    return;
  }

  await transferInRepository.updateStockById(result._id, result.data, session);
};

const applyTransferStock = async (data, productMap, session) => {
  const { TransferType, TransferData, StoreFrom, LocationFrom, StoreTo, LocationTo } =
    data;

  for (const row of TransferData) {
    const product = productMap.get(productIdOf(row));

    // Internal: pehle From stock check + minus, phir To plus
    if (TransferType === "Internal Transfer") {
      await minusStockLine(
        { row, product, Store: StoreFrom, Location: LocationFrom },
        session,
      );
    }

    await plusStockLine(
      { row, product, Store: StoreTo, Location: LocationTo },
      session,
    );
  }
};

const reverseTransferStock = async (data, productMap, session) => {
  const {
    TransferType,
    TransferData,
    StoreFrom,
    LocationFrom,
    StoreTo,
    LocationTo,
  } = data;

  for (const row of TransferData) {
    const product = productMap.get(productIdOf(row));
    await minusStockLine(
      { row, product, Store: StoreTo, Location: LocationTo },
      session,
    );
    if (TransferType === "Internal Transfer") {
      await plusStockLine(
        { row, product, Store: StoreFrom, Location: LocationFrom },
        session,
      );
    }
  }
};

const normalizeByType = (data) => {
  if (data.TransferType === "External Transfer") {
    return {
      ...data,
      LocationFrom: null,
      StoreFrom: null,
    };
  }
  return {
    ...data,
    Account: data.Account || null,
  };
};

const buildTransferDoc = async ({ data, userId, transferCode, session }) => {
  const normalized = normalizeByType(data);
  const productMap = await loadProductMap(normalized.TransferData);
  await applyTransferStock(normalized, productMap, session);

  return {
    ...normalized,
    TransferCode: transferCode,
    PostStatus: false,
    createdBy: userId,
  };
};

export const createTransferInService = async (data, userId) => {
  await assertSalesFlowRefUnique(data.SalesFlowRef);
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastCode = await transferInRepository.findLastTransferCode(session);
      const TransferCode = getNextCode(lastCode);
      const doc = await buildTransferDoc({
        data,
        userId,
        transferCode: TransferCode,
        session,
      });
      created = await transferInRepository.create(doc, userId, session);
    });

    return await transferInRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.transferInAlreadyExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkCreateTransferInService = async (data, userId) => {
  const { transferIns } = data;
  assertSalesFlowRefsUniqueInList(transferIns.map((r) => r.SalesFlowRef));
  for (const row of transferIns) {
    await assertSalesFlowRefUnique(row.SalesFlowRef);
  }
  const session = await mongoose.startSession();
  try {
    let createdIds = [];
    await session.withTransaction(async () => {
      let lastCode = await transferInRepository.findLastTransferCode(session);
      const docs = [];

      for (const item of transferIns) {
        lastCode = getNextCode(lastCode);
        const doc = await buildTransferDoc({
          data: item,
          userId,
          transferCode: lastCode,
          session,
        });
        docs.push(doc);
      }

      const created = await transferInRepository.createMany(docs, session);
      createdIds = created.map((d) => d._id);
    });

    return await transferInRepository.findDetailedByIds(createdIds);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.transferInAlreadyExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

/** Mark Received — PostStatus true only (no voucher, no stock change). */
export const receiveTransferInService = async (data) => {
  const transfer = await transferInRepository.findById(data.transferInId);
  if (!transfer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferInNotFound);
  }
  if (isRcPosted(transfer.PostStatus)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.transferInAlreadyPosted);
  }

  await transferInRepository.updateById(transfer._id, { PostStatus: true });
  return await transferInRepository.findDetailedById(transfer._id);
};

export const postTransferInService = async (data, userId) => {
  const transfer = await transferInRepository.findById(data.transferInId);
  if (!transfer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferInNotFound);
  }
  if (isRcPosted(transfer.PostStatus)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.transferInAlreadyPosted);
  }

  const closeMonths = await transferInRepository.findUserCloseMonths(userId);
  if (isMonthClosed(transfer.TransferInDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }

  const VoucherNumber = buildTransferInVoucherNumber(transfer.TransferCode);
  const VoucherDate =
    String(data.VoucherDate ?? "").trim() || transfer.TransferInDate;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await transferInRepository.createVoucher(
        {
          VoucherType: data.VoucherType || "ETI",
          VoucherNumber,
          VoucherDate,
          Ref: transfer.TransferCode,
          Type: transfer.TransferType,
          VoucharData: data.VoucharData,
          VoucherMainAccount: data.VoucherMainAccount,
          TotalDebit: data.TotalDebit,
          TotalCredit: data.TotalCredit,
          Remarks: data.Remarks,
          status: data.status || "Post",
          createdBy: userId,
        },
        session,
      );

      await transferInRepository.updateById(
        transfer._id,
        {
          PostStatus: true,
          VoucherRef: VoucherNumber,
        },
        session,
      );
    });

    return await transferInRepository.findDetailedById(transfer._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.transferInVoucherExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const transferInListService = async () => {
  return await transferInRepository.findAll();
};

export const transferInDetailService = async (transferInId) => {
  const transfer = await transferInRepository.findDetailedById(transferInId);
  if (!transfer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferInNotFound);
  }
  return transfer;
};

export const updateTransferInService = async (data) => {
  const { transferInId, ...fields } = data;
  const existing = await transferInRepository.findById(transferInId);
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferInNotFound);
  }
  if (isRcPosted(existing.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.transferInCannotUpdatePosted,
    );
  }

  const normalized = normalizeByType(fields);
  if (
    String(normalized.SalesFlowRef || "").trim() !==
    String(existing.SalesFlowRef || "").trim()
  ) {
    await assertSalesFlowRefUnique(normalized.SalesFlowRef, {
      excludeId: transferInId,
    });
  }
  const oldProductMap = await loadProductMap(existing.TransferData || []);
  const newProductMap = await loadProductMap(normalized.TransferData);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await reverseTransferStock(existing, oldProductMap, session);
      await applyTransferStock(normalized, newProductMap, session);
      await transferInRepository.updateById(
        transferInId,
        {
          SalesFlowRef: normalized.SalesFlowRef,
          TransferInDate: normalized.TransferInDate,
          TransferType: normalized.TransferType,
          LocationFrom: normalized.LocationFrom,
          StoreFrom: normalized.StoreFrom,
          LocationTo: normalized.LocationTo,
          StoreTo: normalized.StoreTo,
          Account: normalized.Account,
          TransferData: normalized.TransferData,
          PostStatus: false,
        },
        session,
      );
    });
    return await transferInRepository.findDetailedById(transferInId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.transferInAlreadyExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteTransferInService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const transfer = await transferInRepository.findById(
        data.transferInId,
        session,
      );
      if (!transfer) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferInNotFound);
      }
      if (isRcPosted(transfer.PostStatus)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.transferInCannotDeletePosted,
        );
      }
      const productMap = await loadProductMap(transfer.TransferData || []);
      await reverseTransferStock(transfer, productMap, session);
      await transferInRepository.deleteById(transfer._id, session);
      deletedId = transfer._id;
    });
    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};
