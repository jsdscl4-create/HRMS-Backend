import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { productIdFromRow as productIdOf } from "../../../utils/objectId.js";
import { assertSalesFlowRefUnique } from "../../../utils/salesFlowRef.js";
import { getNextAdjustmentNumber } from "../../../utils/stockAdjustmentCode.js";
import { isRcPosted } from "../../../utils/stock.js";
import { StockAdjustmentRepository } from "./stockAdjustment.repository.js";

const stockAdjustmentRepository = new StockAdjustmentRepository();

const loadProductMap = async (rows) => {
  const productIds = [...new Set(rows.map(productIdOf).filter(Boolean))];
  const products = await stockAdjustmentRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

const normalizeLines = (rows) =>
  rows.map((row) => ({
    product: productIdOf(row),
    lessBox: Number(row.lessBox) || 0,
    addBox: Number(row.addBox) || 0,
    lessAmount: Number(row.lessAmount) || 0,
    addAmount: Number(row.addAmount) || 0,
  }));

const applyStockLine = async (
  { row, product, Store, Location, reverse = false },
  session,
) => {
  const addBox = Number(row.addBox) || 0;
  const lessBox = Number(row.lessBox) || 0;
  const addAmount = Number(row.addAmount) || 0;
  const lessAmount = Number(row.lessAmount) || 0;

  // reverse: undo previous adjustment (add becomes less, less becomes add)
  const qtyAdd = reverse ? lessBox : addBox;
  const qtyLess = reverse ? addBox : lessBox;
  const amtAdd = reverse ? lessAmount : addAmount;
  const amtLess = reverse ? addAmount : lessAmount;

  if (qtyAdd <= 0 && qtyLess <= 0) return;

  const existing = await stockAdjustmentRepository.findStock(
    { Product: product._id, ProductName: product._id, Store, Location },
    session,
  );

  if (!existing) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.stockAdjustmentStockNotFound}: ${product.ProductName}`,
    );
  }

  const available = Number(existing.TotalQuantity) || 0;
  if (qtyLess > 0 && available < qtyLess) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcStockNotAvailable}: ${product.ProductName}. Required: ${qtyLess} boxes, Available: ${available}`,
    );
  }

  const oldQty = available;
  const newQty = oldQty + qtyAdd - qtyLess;
  if (newQty < 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcStockNotAvailable}: ${product.ProductName}. Required: ${qtyLess} boxes, Available: ${available}`,
    );
  }

  const avgRate = Number(existing.AvgRate) || 0;
  const oldAmount = Number(existing.Amount) || 0;
  let newAmount = oldAmount + amtAdd - amtLess;
  if (amtAdd === 0 && amtLess === 0) {
    newAmount = newQty * avgRate;
  }
  if (newAmount < 0) newAmount = 0;

  await stockAdjustmentRepository.updateStockById(
    existing._id,
    {
      TotalQuantity: newQty,
      AvgRate: avgRate,
      Amount: newAmount,
      Product: product._id,
      ProductName: product._id,
    },
    session,
  );
};

const applyAdjustmentStock = async (
  { AdjustmentData, Store, Location, reverse = false },
  productMap,
  session,
) => {
  for (const row of AdjustmentData) {
    const product = productMap.get(productIdOf(row));
    await applyStockLine(
      { row, product, Store, Location, reverse },
      session,
    );
  }
};

const buildAdjustmentDoc = async ({
  data,
  userId,
  adjustmentNumber,
  session,
}) => {
  const AdjustmentData = normalizeLines(data.AdjustmentData);
  const productMap = await loadProductMap(AdjustmentData);

  await applyAdjustmentStock(
    {
      AdjustmentData,
      Store: data.Store,
      Location: data.Location,
      reverse: false,
    },
    productMap,
    session,
  );

  return {
    AdjustmentNumber: adjustmentNumber,
    AdjustmentDate: data.AdjustmentDate,
    SalesFlowRef: data.SalesFlowRef || "",
    Store: data.Store,
    Location: data.Location,
    AdjustmentData,
    PostStatus: false,
    createdBy: userId,
  };
};

export const createStockAdjustmentService = async (data, userId) => {
  await assertSalesFlowRefUnique(data.SalesFlowRef, { allowEmpty: true });
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastNumber =
        await stockAdjustmentRepository.findLastAdjustmentNumber(session);
      const AdjustmentNumber = getNextAdjustmentNumber(lastNumber);
      const doc = await buildAdjustmentDoc({
        data,
        userId,
        adjustmentNumber: AdjustmentNumber,
        session,
      });
      created = await stockAdjustmentRepository.create(doc, userId, session);
    });

    return await stockAdjustmentRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.stockAdjustmentAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateStockAdjustmentService = async (data, userId) => {
  const { stockAdjustmentId, ...payload } = data;
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const existing =
        await stockAdjustmentRepository.findById(stockAdjustmentId, session);
      if (!existing) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.stockAdjustmentNotFound,
        );
      }
      if (isRcPosted(existing.PostStatus)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.stockAdjustmentCannotUpdatePosted,
        );
      }

      if (
        payload.SalesFlowRef !== undefined &&
        String(payload.SalesFlowRef || "").trim() !==
          String(existing.SalesFlowRef || "").trim()
      ) {
        await assertSalesFlowRefUnique(payload.SalesFlowRef, {
          excludeId: stockAdjustmentId,
          allowEmpty: true,
        });
      }

      const oldProductMap = await loadProductMap(existing.AdjustmentData);
      await applyAdjustmentStock(
        {
          AdjustmentData: existing.AdjustmentData,
          Store: existing.Store,
          Location: existing.Location,
          reverse: true,
        },
        oldProductMap,
        session,
      );

      const AdjustmentData = normalizeLines(payload.AdjustmentData);
      const productMap = await loadProductMap(AdjustmentData);
      await applyAdjustmentStock(
        {
          AdjustmentData,
          Store: payload.Store,
          Location: payload.Location,
          reverse: false,
        },
        productMap,
        session,
      );

      const updated = await stockAdjustmentRepository.updateById(
        stockAdjustmentId,
        {
          AdjustmentDate: payload.AdjustmentDate,
          SalesFlowRef: payload.SalesFlowRef || "",
          Store: payload.Store,
          Location: payload.Location,
          AdjustmentData,
          updatedBy: userId,
        },
        session,
      );
      updatedId = updated._id;
    });

    return await stockAdjustmentRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteStockAdjustmentService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const existing = await stockAdjustmentRepository.findById(
        data.stockAdjustmentId,
        session,
      );
      if (!existing) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.stockAdjustmentNotFound,
        );
      }
      if (isRcPosted(existing.PostStatus)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.stockAdjustmentCannotDeletePosted,
        );
      }

      // reverse both add and less on TotalProduct stock
      const productMap = await loadProductMap(existing.AdjustmentData);
      await applyAdjustmentStock(
        {
          AdjustmentData: existing.AdjustmentData,
          Store: existing.Store,
          Location: existing.Location,
          reverse: true,
        },
        productMap,
        session,
      );

      await stockAdjustmentRepository.deleteById(existing._id, session);
      deletedId = existing._id;
    });

    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const stockAdjustmentListService = async () =>
  stockAdjustmentRepository.findAll();

export const stockAdjustmentDetailService = async (stockAdjustmentId) => {
  const doc =
    await stockAdjustmentRepository.findDetailedById(stockAdjustmentId);
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.stockAdjustmentNotFound);
  }
  return doc;
};

/** Post — PostStatus true only (add/less both; no voucher). */
export const bulkPostStockAdjustmentService = async (data) => {
  const ids = [];
  for (const stockAdjustmentId of data.stockAdjustmentIds) {
    const existing =
      await stockAdjustmentRepository.findById(stockAdjustmentId);
    if (!existing) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.stockAdjustmentNotFound);
    }
    if (isRcPosted(existing.PostStatus)) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.stockAdjustmentAlreadyPosted,
      );
    }
    await stockAdjustmentRepository.updateById(stockAdjustmentId, {
      PostStatus: true,
    });
    ids.push(stockAdjustmentId);
  }
  return await stockAdjustmentRepository.findDetailedByIds(ids);
};

/** Unpost — PostStatus false only (no voucher). */
export const bulkUnpostStockAdjustmentService = async (data) => {
  const ids = [];
  for (const stockAdjustmentId of data.stockAdjustmentIds) {
    const existing =
      await stockAdjustmentRepository.findById(stockAdjustmentId);
    if (!existing) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.stockAdjustmentNotFound);
    }
    if (!isRcPosted(existing.PostStatus)) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.stockAdjustmentNotPosted,
      );
    }
    await stockAdjustmentRepository.updateById(stockAdjustmentId, {
      PostStatus: false,
    });
    ids.push(stockAdjustmentId);
  }
  return await stockAdjustmentRepository.findDetailedByIds(ids);
};
