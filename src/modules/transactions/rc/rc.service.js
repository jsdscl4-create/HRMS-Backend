import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { getNextCode } from "../../../utils/nextCode.js";
import {
  calcTotalBoxes,
  hasValidPacking,
  isRcPosted,
  productRate,
  weightedAvgRate,
} from "../../../utils/stock.js";
import { productIdFromRow } from "../../../utils/objectId.js";
import { assertSalesFlowRefUnique } from "../../../utils/salesFlowRef.js";
import {
  isRcDateInRange,
  sameKarachiDay,
  toKarachiYmd,
} from "../../../utils/date.js";
import { RcRepository } from "./rc.repository.js";

const rcRepository = new RcRepository();
const productIdOf = (row) => productIdFromRow(row, ["productId", "product"]);

const toBoolStatus = (value) => {
  if (value === undefined) return undefined;
  return isRcPosted(value);
};

const loadProductMap = async (rows) => {
  const productIds = [...new Set(rows.map(productIdOf).filter(Boolean))];
  const products = await rcRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    const found = new Set(products.map((p) => String(p._id)));
    const missing = productIds.filter((id) => !found.has(String(id)));
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      missing.length
        ? `${labels.rcProductNotFound}: ${missing.join(", ")}`
        : labels.rcProductNotFound,
    );
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

/** New lines are productId/ctn/box. Old lines are product/carton/totalBox with box 0. */
const normalizeRcLine = (row) => {
  const productId = productIdOf(row);
  const ctn = Number(row?.ctn ?? row?.carton) || 0;
  let box = Number(row?.box) || 0;
  const totalBox = Number(row?.totalBox) || 0;
  if (ctn === 0 && box === 0 && totalBox > 0) box = totalBox;
  return { productId, product: productId, ctn, carton: ctn, box, totalBox };
};

/** Persist totalBox = (ctn × BoxinCarton) + box so Stock Flow / dumps can sum it. */
const withPersistedTotalBoxes = (rows, productMap) =>
  (Array.isArray(rows) ? rows : []).map((row) => {
    const line = normalizeRcLine(row);
    const product = productMap.get(String(line.productId));
    const { totalBoxes } = calcTotalBoxes(line, product);
    return {
      productId: line.productId,
      ctn: line.ctn,
      box: line.box,
      totalBox: totalBoxes,
    };
  });

const lineProduct = (row, productMap) => {
  const line = normalizeRcLine(row);
  const product = productMap.get(String(line.productId));
  if (!product) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      `${labels.rcProductNotFound}: ${line.productId || "missing"}`,
    );
  }
  if (!hasValidPacking(product)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcProductPackingInvalid}: ${product.ProductName}`,
    );
  }
  const { totalBoxes } = calcTotalBoxes(line, product);
  if (totalBoxes <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Invalid quantity for product ${product.ProductName}`,
    );
  }
  return { product, totalBoxes };
};

const findRcStock = (product, Store, Location, session) =>
  rcRepository.findStock(
    {
      // ProductName in TotalProduct is product _id (legacy), not display name —
      // searching by SKU name missed rows and created duplicate TotalProduct.
      Product: product._id,
      ProductName: product._id,
      Store,
      Location,
    },
    session,
  );

const applyRcStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const { product, totalBoxes } = lineProduct(row, productMap);
    const existing = await findRcStock(product, Store, Location, session);
    const rate = productRate(product);

    if (!existing) {
      await rcRepository.createStock(
        {
          ProductName: String(product._id),
          Product: product._id,
          Store,
          Location,
          TotalQuantity: totalBoxes,
          AvgRate: rate,
          Amount: totalBoxes * rate,
        },
        session,
      );
      continue;
    }

    const oldQty = Number(existing.TotalQuantity) || 0;
    const newQty = oldQty + totalBoxes;
    const newAvg = weightedAvgRate(oldQty, existing.AvgRate, totalBoxes, rate);
    await rcRepository.updateStockById(
      existing._id,
      {
        TotalQuantity: newQty,
        AvgRate: newAvg,
        Amount: newQty * newAvg,
        ProductName: existing.ProductName || String(product._id),
      },
      session,
    );
  }
};

const reverseRcStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const line = normalizeRcLine(row);
    const { product, totalBoxes } = lineProduct(row, productMap);
    const packing = calcTotalBoxes(line, product);
    const existing = await findRcStock(product, Store, Location, session);
    const available = Number(existing?.TotalQuantity) || 0;
    if (!existing || available < totalBoxes) {
      const code = product.code ? ` [${product.code}]` : "";
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.rcStockNotAvailable}: ${product.ProductName}${code}. Required: ${totalBoxes} boxes (carton ${packing.ctn} × ${packing.boxInCtn} + box ${packing.box}), Available: ${available}`,
      );
    }
    const newQty = available - totalBoxes;
    const avgRate = Number(existing.AvgRate) || 0;
    await rcRepository.updateStockById(
      existing._id,
      {
        TotalQuantity: newQty,
        AvgRate: newQty > 0 ? avgRate : 0,
        Amount: newQty > 0 ? newQty * avgRate : 0,
        ProductName: existing.ProductName || String(product._id),
      },
      session,
    );
  }
};

const assertRcDateAllowed = (rcDate) => {
  if (!isRcDateInRange(rcDate)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.rcDateOutOfRange);
  }
};

export const createRcService = async (data, userId) => {
  assertRcDateAllowed(data.RcDate);
  await assertSalesFlowRefUnique(data.SalesFlowRef);
  const productMap = await loadProductMap(data.RcData);

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastCode = await rcRepository.findLastCode(session);
      const RcCode = getNextCode(lastCode);
      const PostStatus = toBoolStatus(data.PostStatus);

      const RcData = withPersistedTotalBoxes(data.RcData, productMap);
      created = await rcRepository.create(
        {
          RcCode,
          RcData,
          Vendor: data.Vendor,
          Store: data.Store,
          Location: data.Location,
          RcDate: toKarachiYmd(data.RcDate) || data.RcDate,
          SalesFlowRef: data.SalesFlowRef,
          ...(PostStatus !== undefined ? { PostStatus } : {}),
          createBy: userId,
        },
        session,
      );

      await applyRcStock(
        RcData,
        data.Store,
        data.Location,
        productMap,
        session,
      );
    });

    return await rcRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.rcAlreadyExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateRcService = async (data, userId) => {
  const { rcId, ...fields } = data;
  const existing = await rcRepository.findById(rcId);
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcNotFound);
  }
  if (isRcPosted(existing.PostStatus)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.rcCannotUpdatePosted);
  }

  if (!sameKarachiDay(fields.RcDate, existing.RcDate)) {
    assertRcDateAllowed(fields.RcDate);
  }

  if (
    fields.SalesFlowRef !== undefined &&
    String(fields.SalesFlowRef).trim() !== String(existing.SalesFlowRef || "").trim()
  ) {
    await assertSalesFlowRefUnique(fields.SalesFlowRef, { excludeId: rcId });
  }

  const productMap = await loadProductMap(fields.RcData);
  const newRows = withPersistedTotalBoxes(fields.RcData, productMap);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // update = sirf stock ADD (check/minus nahi). minus + check sirf unpost me
      await applyRcStock(
        newRows,
        fields.Store,
        fields.Location,
        productMap,
        session,
      );

      const PostStatus = toBoolStatus(fields.PostStatus);
      await rcRepository.updateById(
        rcId,
        {
          RcData: newRows,
          Vendor: fields.Vendor,
          Store: fields.Store,
          Location: fields.Location,
          RcDate: toKarachiYmd(fields.RcDate) || fields.RcDate,
          SalesFlowRef: fields.SalesFlowRef,
          ...(PostStatus !== undefined ? { PostStatus } : {}),
          createBy: userId,
        },
        session,
      );
    });

    return await rcRepository.findDetailedById(rcId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const rcListService = async (query = {}) => {
  const pageRaw = query.page;
  const limitRaw = query.limit;
  const hasPaging =
    pageRaw !== undefined &&
    pageRaw !== null &&
    String(pageRaw).trim() !== "" &&
    limitRaw !== undefined &&
    limitRaw !== null &&
    String(limitRaw).trim() !== "";

  // No page/limit → full list (purchase invoice / RC form pickers)
  if (!hasPaging) {
    return await rcRepository.findAll();
  }

  return await rcRepository.findPage({
    page: pageRaw,
    limit: limitRaw,
    search: query.search,
  });
};

export const postRcService = async (data) => {
  const { rcId } = data;
  const existing = await rcRepository.findById(rcId);
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcNotFound);
  }
  if (isRcPosted(existing.PostStatus)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.rcAlreadyPosted);
  }

  const rows = existing.RcData || [];
  const productMap = await loadProductMap(rows);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await applyRcStock(
        rows,
        existing.Store,
        existing.Location,
        productMap,
        session,
      );
      await rcRepository.updateById(rcId, { PostStatus: true }, session);
    });

    return await rcRepository.findDetailedById(rcId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const unpostRcService = async (data) => {
  const { rcId } = data;
  const existing = await rcRepository.findById(rcId);
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcNotFound);
  }
  if (!isRcPosted(existing.PostStatus)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.rcNotPosted);
  }

  const rows = existing.RcData || [];
  const productMap = await loadProductMap(rows);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await reverseRcStock(
        rows,
        existing.Store,
        existing.Location,
        productMap,
        session,
      );
      await rcRepository.updateById(
        rcId,
        { PostStatus: false },
        session,
      );
    });

    return await rcRepository.findDetailedById(rcId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};
