import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import {
  calcTotalBoxes,
  isRcPosted,
  productRate,
  weightedAvgRate,
} from "../../../utils/stock.js";
import {
  assertSalesFlowRefUnique,
  assertSalesFlowRefsUniqueInList,
} from "../../../utils/salesFlowRef.js";
import { idOf } from "../../../utils/objectId.js";
import { getNextReplacementNumber } from "../../../utils/stockReplacementCode.js";
import { StockReplacementRepository } from "./stockReplacement.repository.js";

const stockReplacementRepository = new StockReplacementRepository();

const loadProductMap = async (rows) => {
  const productIds = [
    ...new Set(
      rows
        .flatMap((row) => [idOf(row.productFrom), idOf(row.productTo)])
        .filter(Boolean),
    ),
  ];
  const products = await stockReplacementRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

const qtyFromRow = (row, product, side) => {
  if (side === "from") {
    const explicit = Number(row.totalBoxesFrom) || 0;
    if (explicit > 0) return { totalBoxes: explicit };
    return calcTotalBoxes(
      {
        carton: row.cartonFrom,
        box: row.boxFrom,
        totalBox: row.totalBoxesFrom,
      },
      product,
    );
  }

  // productTo: prefer totalBoxesTo for stock minus
  const explicit = Number(row.totalBoxesTo) || 0;
  if (explicit > 0) return { totalBoxes: explicit };
  return calcTotalBoxes(
    {
      carton: row.cartonTo,
      box: row.boxTo,
      totalBox: row.totalBoxesTo,
    },
    product,
  );
};

const normalizeLines = (rows, productMap) =>
  rows.map((row) => {
    const productFrom = productMap.get(idOf(row.productFrom));
    const productTo = productMap.get(idOf(row.productTo));
    const fromCalc = qtyFromRow(row, productFrom, "from");
    const toCalc = qtyFromRow(row, productTo, "to");

    if (fromCalc.totalBoxes <= 0) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `Invalid From quantity for product ${productFrom.ProductName}`,
      );
    }
    if (toCalc.totalBoxes <= 0) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `Invalid To quantity for product ${productTo.ProductName}`,
      );
    }

    return {
      id: row.id,
      productFrom: idOf(row.productFrom),
      productTo: idOf(row.productTo),
      boxFrom: Number(row.boxFrom) || 0,
      cartonFrom: Number(row.cartonFrom) || 0,
      unitFrom: Number(row.unitFrom) || 0,
      fromValue: Number(row.fromValue) || 0,
      totalBoxesFrom: fromCalc.totalBoxes,
      boxTo: Number(row.boxTo) || 0,
      cartonTo: Number(row.cartonTo) || 0,
      unitTo: Number(row.unitTo) || 0,
      ToValue: Number(row.ToValue) || 0,
      totalBoxesTo: toCalc.totalBoxes,
      Reason: row.Reason || "",
    };
  });

// Create: minus productTo.totalBoxesTo from TotalProduct stock.
// Delete/reverse: plus that qty back. Missing/insufficient stock → error.
const applyProductToStock = async (
  { row, productTo, Store, Location, reverse = false },
  session,
) => {
  const qty = Number(row.totalBoxesTo) || 0;
  if (qty <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Invalid To quantity for product ${productTo.ProductName}`,
    );
  }

  const existing = await stockReplacementRepository.findStock(
    { Product: productTo._id, ProductName: productTo._id, Store, Location },
    session,
  );

  if (!existing) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcStockNotAvailable}: ${productTo.ProductName} (productTo). Required: ${qty} boxes, Available: 0`,
    );
  }

  const available = Number(existing.TotalQuantity) || 0;
  const avgRate = Number(existing.AvgRate) || 0;

  if (!reverse) {
    if (available < qty) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.rcStockNotAvailable}: ${productTo.ProductName} (productTo). Required: ${qty} boxes, Available: ${available}`,
      );
    }

    const newQty = available - qty;
    await stockReplacementRepository.updateStockById(
      existing._id,
      {
        TotalQuantity: newQty,
        AvgRate: avgRate,
        Amount: newQty * avgRate,
        Product: productTo._id,
        ProductName: productTo._id,
      },
      session,
    );
    return;
  }

  // reverse: restore productTo qty into TotalProduct
  const newQty = available + qty;
  await stockReplacementRepository.updateStockById(
    existing._id,
    {
      TotalQuantity: newQty,
      AvgRate: avgRate,
      Amount: newQty * avgRate,
      Product: productTo._id,
      ProductName: productTo._id,
    },
    session,
  );
};

// Create: add productFrom into DamageProduct. Delete/reverse: remove from damage.
const applyProductFromDamage = async (
  { row, productFrom, Store, Location, reverse = false },
  session,
) => {
  const qty = Number(row.totalBoxesFrom) || 0;
  if (qty <= 0) return;

  const rate =
    Number(row.fromValue) && qty
      ? Number(row.fromValue) / qty
      : productRate(productFrom);

  const existing = await stockReplacementRepository.findDamage(
    { ProductName: productFrom._id, Store, Location },
    session,
  );

  if (!reverse) {
    if (!existing) {
      await stockReplacementRepository.createDamage(
        {
          ProductName: productFrom._id,
          Store,
          Location,
          TotalQuantity: qty,
          AvgRate: rate,
          Amount: qty * rate,
        },
        session,
      );
      return;
    }

    const oldQty = Number(existing.TotalQuantity) || 0;
    const newQty = oldQty + qty;
    const newAvg = weightedAvgRate(oldQty, existing.AvgRate, qty, rate);
    await stockReplacementRepository.updateDamageById(
      existing._id,
      {
        TotalQuantity: newQty,
        AvgRate: newAvg,
        Amount: newQty * newAvg,
      },
      session,
    );
    return;
  }

  // reverse: remove damage qty; delete doc if zero
  if (!existing) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.stockReplacementDamageNotFound}: ${productFrom.ProductName}`,
    );
  }

  const available = Number(existing.TotalQuantity) || 0;
  if (available < qty) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.stockReplacementDamageNotEnough}: ${productFrom.ProductName}. Required: ${qty}, Available: ${available}`,
    );
  }

  const newQty = available - qty;
  if (newQty <= 0) {
    await stockReplacementRepository.deleteDamageById(existing._id, session);
    return;
  }

  const avgRate = Number(existing.AvgRate) || 0;
  await stockReplacementRepository.updateDamageById(
    existing._id,
    {
      TotalQuantity: newQty,
      AvgRate: avgRate,
      Amount: newQty * avgRate,
    },
    session,
  );
};

const assertProductFromInStock = async (
  { productFrom, Store, Location },
  session,
) => {
  const existing = await stockReplacementRepository.findStock(
    { Product: productFrom._id, ProductName: productFrom._id, Store, Location },
    session,
  );
  if (!existing) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.stockReplacementStockNotFound}: ${productFrom.ProductName} (productFrom)`,
    );
  }
};

const applyReplacementLines = async (
  { ReplacementData, Store, Location, reverse = false },
  productMap,
  session,
) => {
  for (const row of ReplacementData) {
    const productFrom = productMap.get(idOf(row.productFrom));
    const productTo = productMap.get(idOf(row.productTo));

    if (!reverse) {
      await assertProductFromInStock(
        { productFrom, Store, Location },
        session,
      );
      await applyProductToStock(
        { row, productTo, Store, Location, reverse: false },
        session,
      );
      await applyProductFromDamage(
        { row, productFrom, Store, Location, reverse: false },
        session,
      );
    } else {
      // reverse: restore productTo stock + remove damage productFrom
      await applyProductToStock(
        { row, productTo, Store, Location, reverse: true },
        session,
      );
      await applyProductFromDamage(
        { row, productFrom, Store, Location, reverse: true },
        session,
      );
    }
  }
};

const buildReplacementDoc = async ({
  data,
  userId,
  replacementNumber,
  session,
}) => {
  const productMap = await loadProductMap(data.ReplacementData);
  const ReplacementData = normalizeLines(data.ReplacementData, productMap);

  await applyReplacementLines(
    {
      ReplacementData,
      Store: data.Store,
      Location: data.Location,
      reverse: false,
    },
    productMap,
    session,
  );

  return {
    ReplacementNumber: replacementNumber,
    ReplacementDate: data.ReplacementDate,
    StockNo: data.StockNo || "",
    Customer: data.Customer,
    SalesFlowRef: data.SalesFlowRef,
    Store: data.Store,
    Location: data.Location,
    ReplacementData,
    PostStatus: false,
    createdBy: userId,
  };
};

export const createStockReplacementService = async (data, userId) => {
  await assertSalesFlowRefUnique(data.SalesFlowRef);
  const customer = await stockReplacementRepository.findCustomerById(
    data.Customer,
  );
  if (!customer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  }

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastNumber =
        await stockReplacementRepository.findLastReplacementNumber(session);
      const ReplacementNumber = getNextReplacementNumber(lastNumber);
      const doc = await buildReplacementDoc({
        data,
        userId,
        replacementNumber: ReplacementNumber,
        session,
      });
      created = await stockReplacementRepository.create(doc, userId, session);
    });

    return await stockReplacementRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.stockReplacementAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateStockReplacementService = async (data, userId) => {
  const { stockReplacementId, ...payload } = data;

  const customer = await stockReplacementRepository.findCustomerById(
    payload.Customer,
  );
  if (!customer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  }

  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const existing = await stockReplacementRepository.findById(
        stockReplacementId,
        session,
      );
      if (!existing) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.stockReplacementNotFound,
        );
      }
      if (isRcPosted(existing.PostStatus)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.stockReplacementCannotUpdatePosted,
        );
      }

      if (
        payload.SalesFlowRef !== undefined &&
        String(payload.SalesFlowRef).trim() !==
          String(existing.SalesFlowRef || "").trim()
      ) {
        await assertSalesFlowRefUnique(payload.SalesFlowRef, {
          excludeId: stockReplacementId,
        });
      }

      const oldProductMap = await loadProductMap(existing.ReplacementData);
      await applyReplacementLines(
        {
          ReplacementData: existing.ReplacementData,
          Store: existing.Store,
          Location: existing.Location,
          reverse: true,
        },
        oldProductMap,
        session,
      );

      const productMap = await loadProductMap(payload.ReplacementData);
      const ReplacementData = normalizeLines(
        payload.ReplacementData,
        productMap,
      );
      await applyReplacementLines(
        {
          ReplacementData,
          Store: payload.Store,
          Location: payload.Location,
          reverse: false,
        },
        productMap,
        session,
      );

      const updated = await stockReplacementRepository.updateById(
        stockReplacementId,
        {
          ReplacementDate: payload.ReplacementDate,
          StockNo: payload.StockNo || "",
          Customer: payload.Customer,
          SalesFlowRef: payload.SalesFlowRef,
          Store: payload.Store,
          Location: payload.Location,
          ReplacementData,
          updatedBy: userId,
        },
        session,
      );
      updatedId = updated._id;
    });

    return await stockReplacementRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteStockReplacementService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const existing = await stockReplacementRepository.findById(
        data.stockReplacementId,
        session,
      );
      if (!existing) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.stockReplacementNotFound,
        );
      }
      if (isRcPosted(existing.PostStatus)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.stockReplacementCannotDeletePosted,
        );
      }

      const productMap = await loadProductMap(existing.ReplacementData);
      await applyReplacementLines(
        {
          ReplacementData: existing.ReplacementData,
          Store: existing.Store,
          Location: existing.Location,
          reverse: true,
        },
        productMap,
        session,
      );

      await stockReplacementRepository.deleteById(existing._id, session);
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

export const stockReplacementListService = async () =>
  stockReplacementRepository.findAll();

export const stockReplacementDetailService = async (stockReplacementId) => {
  const doc =
    await stockReplacementRepository.findDetailedById(stockReplacementId);
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.stockReplacementNotFound);
  }
  return doc;
};

export const bulkCreateStockReplacementService = async (data, userId) => {
  const { stockReplacements } = data;
  assertSalesFlowRefsUniqueInList(
    stockReplacements.map((r) => r.SalesFlowRef),
  );
  for (const row of stockReplacements) {
    await assertSalesFlowRefUnique(row.SalesFlowRef);
  }
  const session = await mongoose.startSession();
  try {
    let createdIds = [];
    await session.withTransaction(async () => {
      let lastNumber =
        await stockReplacementRepository.findLastReplacementNumber(session);
      const docs = [];
      for (const item of stockReplacements) {
        const customer = await stockReplacementRepository.findCustomerById(
          item.Customer,
        );
        if (!customer) {
          throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
        }
        lastNumber = getNextReplacementNumber(lastNumber);
        const doc = await buildReplacementDoc({
          data: item,
          userId,
          replacementNumber: lastNumber,
          session,
        });
        docs.push(doc);
      }
      const created = await stockReplacementRepository.createMany(docs, session);
      createdIds = created.map((d) => d._id);
    });
    return await stockReplacementRepository.findDetailedByIds(createdIds);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.stockReplacementAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

const postOne = async ({ stockReplacementId, session }) => {
  const existing = await stockReplacementRepository.findById(
    stockReplacementId,
    session,
  );
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.stockReplacementNotFound);
  }
  if (isRcPosted(existing.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.stockReplacementAlreadyPosted,
    );
  }
  await stockReplacementRepository.updateById(
    existing._id,
    { PostStatus: true },
    session,
  );
  return existing._id;
};

const unpostOne = async ({ stockReplacementId, session }) => {
  const existing = await stockReplacementRepository.findById(
    stockReplacementId,
    session,
  );
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.stockReplacementNotFound);
  }
  if (!isRcPosted(existing.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.stockReplacementNotPosted,
    );
  }
  await stockReplacementRepository.updateById(
    existing._id,
    { PostStatus: false },
    session,
  );
  return existing._id;
};

export const postStockReplacementService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await postOne({
        stockReplacementId: data.stockReplacementId,
        session,
      });
    });
    return await stockReplacementRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkPostStockReplacementService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const stockReplacementId of data.stockReplacementIds) {
        ids.push(await postOne({ stockReplacementId, session }));
      }
    });
    return await stockReplacementRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const unpostStockReplacementService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await unpostOne({
        stockReplacementId: data.stockReplacementId,
        session,
      });
    });
    return await stockReplacementRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkUnpostStockReplacementService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const stockReplacementId of data.stockReplacementIds) {
        ids.push(await unpostOne({ stockReplacementId, session }));
      }
    });
    return await stockReplacementRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};
