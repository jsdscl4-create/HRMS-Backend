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
} from "../../../utils/salesFlowRef.js";
import { idOf, productIdFromRow as productIdOf } from "../../../utils/objectId.js";
import { loadAdministrativeStrict } from "../../../utils/assertAdminVoucherAccounts.js";
import { buildTransferInVoucher } from "../../../utils/buildTransferInVoucher.js";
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

const isLinkedFromTransferOut = (doc) => Boolean(idOf(doc?.TransferOutRef));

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
    { Product: product._id, ProductName: product._id, Store, Location },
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
    { Product: product._id, ProductName: product._id, Store, Location },
    session,
  );
  const result = buildStockUpsert({ row, product, Store, Location, existing });

  if (result.create) {
    await transferInRepository.createStock(result.data, session);
    return;
  }

  await transferInRepository.updateStockById(result._id, result.data, session);
};

/** Destination only — used on Receive for TO-linked Internal TI. */
const applyDestinationStock = async (data, productMap, session) => {
  const { TransferData, StoreTo, LocationTo } = data;
  for (const row of TransferData) {
    const product = productMap.get(productIdOf(row));
    await plusStockLine(
      { row, product, Store: StoreTo, Location: LocationTo },
      session,
    );
  }
};

const reverseDestinationStock = async (data, productMap, session) => {
  const { TransferData, StoreTo, LocationTo } = data;
  for (const row of TransferData) {
    const product = productMap.get(productIdOf(row));
    await minusStockLine(
      { row, product, Store: StoreTo, Location: LocationTo },
      session,
    );
  }
};

/** Legacy manual TI create path (From minus + To plus). Kept for delete reverse of old docs. */
const reverseLegacyTransferStock = async (data, productMap, session) => {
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

const mapTransferOutLinesToIn = (rows = []) =>
  (Array.isArray(rows) ? rows : []).map((row, index) => ({
    id: row.id ?? index + 1,
    product: productIdOf(row) || row.product,
    box: Number(row.box) || 0,
    totalBox: Number(row.totalBox) || 0,
    Rate: Number(row.Rate) || 0,
    GrossAmount: Number(row.GrossAmount) || Number(row.value) || 0,
  }));

/**
 * Auto-create Internal Transfer In from posted Transfer Out.
 * No stock move — destination stock applies on Receive.
 */
export const createTransferInFromTransferOut = async (
  transferOut,
  userId,
  session,
) => {
  if (String(transferOut?.TransferType || "").trim() !== "Internal Transfer") {
    return null;
  }

  const transferOutId = transferOut._id;
  const existing = await transferInRepository.findByTransferOutRef(
    transferOutId,
    session,
  );
  if (existing) {
    throw new AppError(HTTP_STATUS.CONFLICT, labels.transferInAlreadyLinked);
  }

  const SalesFlowRef = `TI-${String(transferOut.TransferCode || "").trim()}`;
  await assertSalesFlowRefUnique(SalesFlowRef, { session });

  const lastCode = await transferInRepository.findLastTransferCode(session);
  const TransferCode = getNextCode(lastCode);
  const TransferData = mapTransferOutLinesToIn(transferOut.TransferData);

  return await transferInRepository.create(
    {
      TransferCode,
      SalesFlowRef,
      TransferInDate: transferOut.TransferOutDate,
      TransferType: "Internal Transfer",
      LocationFrom: transferOut.LocationFrom,
      StoreFrom: transferOut.StoreFrom,
      LocationTo: transferOut.LocationTo,
      StoreTo: transferOut.StoreTo,
      Account: null,
      TransferData,
      TransferOutRef: transferOutId,
      PostStatus: false,
    },
    userId,
    session,
  );
};

/** Mark linked TI received without stock (legacy TO already moved dest stock). */
export const markTransferInReceivedNoStock = async (transferInId, session) => {
  if (!transferInId) return;
  await transferInRepository.updateById(
    transferInId,
    { PostStatus: true },
    session,
  );
};

/**
 * Remove linked TI when Transfer Out is unposted.
 * sourceOnly + received → block. Legacy auto-received → delete doc only.
 */
export const deleteUnreceivedTransferInForOut = async (
  transferOut,
  session,
) => {
  const transferOutId = transferOut?._id || transferOut;
  const linked = await transferInRepository.findByTransferOutRef(
    transferOutId,
    session,
  );
  if (!linked) return null;

  const sourceOnly =
    String(transferOut?.InternalStockMode || "") === "sourceOnly";

  if (isRcPosted(linked.PostStatus) && sourceOnly) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.transferOutCannotUnpostWithReceivedTransferIn,
    );
  }

  await transferInRepository.deleteById(linked._id, session);
  return linked._id;
};

export const createTransferInService = async () => {
  throw new AppError(
    HTTP_STATUS.BAD_REQUEST,
    labels.transferInManualCreateDisabled,
  );
};

export const bulkCreateTransferInService = async () => {
  throw new AppError(
    HTTP_STATUS.BAD_REQUEST,
    labels.transferInManualCreateDisabled,
  );
};

/** Receive — destination stock + / PostStatus true. */
export const receiveTransferInService = async (data) => {
  const transfer = await transferInRepository.findById(data.transferInId);
  if (!transfer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferInNotFound);
  }
  if (isRcPosted(transfer.PostStatus)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.transferInAlreadyPosted);
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const productMap = await loadProductMap(transfer.TransferData || []);
      // Linked Internal TI: stock lands on receive. Legacy unlinked already moved on create.
      if (isLinkedFromTransferOut(transfer)) {
        await applyDestinationStock(transfer, productMap, session);
      }
      await transferInRepository.updateById(
        transfer._id,
        { PostStatus: true },
        session,
      );
    });
    return await transferInRepository.findDetailedById(transfer._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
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

  const admin = await loadAdministrativeStrict();
  const built = buildTransferInVoucher(transfer, admin);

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
          VoucharData: built.VoucharData,
          VoucherMainAccount: built.VoucherMainAccount,
          TotalDebit: built.TotalDebit,
          TotalCredit: built.TotalCredit,
          Remarks: built.Remarks || data.Remarks,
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
  const { transferInId } = data;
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
  if (isLinkedFromTransferOut(existing)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.transferInLinkedCannotUpdate,
    );
  }
  throw new AppError(
    HTTP_STATUS.BAD_REQUEST,
    labels.transferInManualCreateDisabled,
  );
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
      if (isLinkedFromTransferOut(transfer)) {
        // Unreceived linked TI — no destination stock yet
      } else {
        await reverseLegacyTransferStock(transfer, productMap, session);
      }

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
