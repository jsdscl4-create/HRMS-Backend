import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { getNextCode } from "../../../utils/nextCode.js";
import {
  buildStockDecrement,
  buildStockUpsert,
  calcTotalBoxes,
  hasValidPacking,
  isRcPosted,
} from "../../../utils/stock.js";
import { productIdFromRow } from "../../../utils/objectId.js";
import { assertSalesFlowRefUnique } from "../../../utils/salesFlowRef.js";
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

const applyStockLine = async ({ row, product, Store, Location }, session) => {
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

  const existing = await rcRepository.findStock(
    { Product: product._id, ProductName: product.ProductName, Store, Location },
    session,
  );
  const result = buildStockUpsert({ row, product, Store, Location, existing });

  if (result.create) {
    await rcRepository.createStock(result.data, session);
    return;
  }

  await rcRepository.updateStockById(result._id, result.data, session);
};

const reverseStockLine = async ({ row, product, Store, Location }, session) => {
  if (!hasValidPacking(product)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcProductPackingInvalid}: ${product.ProductName}`,
    );
  }

  const existing = await rcRepository.findStock(
    { Product: product._id, ProductName: product.ProductName, Store, Location },
    session,
  );
  const result = buildStockDecrement({ row, product, existing });

  if (!result.ok) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcStockNotAvailable}: ${product.ProductName}`,
    );
  }

  await rcRepository.updateStockById(result._id, result.data, session);
};

const applyRcStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    await applyStockLine({ row, product, Store, Location }, session);
  }
};

const reverseRcStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    await reverseStockLine({ row, product, Store, Location }, session);
  }
};

export const createRcService = async (data, userId) => {
  await assertSalesFlowRefUnique(data.SalesFlowRef);
  const productMap = await loadProductMap(data.RcData);

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastCode = await rcRepository.findLastCode(session);
      const RcCode = getNextCode(lastCode);
      const PostStatus = toBoolStatus(data.PostStatus);

      created = await rcRepository.create(
        {
          RcCode,
          RcData: data.RcData,
          Vendor: data.Vendor,
          Store: data.Store,
          Location: data.Location,
          RcDate: data.RcDate,
          SalesFlowRef: data.SalesFlowRef,
          ...(PostStatus !== undefined ? { PostStatus } : {}),
          createBy: userId,
        },
        session,
      );

      await applyRcStock(
        data.RcData,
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

  if (
    fields.SalesFlowRef !== undefined &&
    String(fields.SalesFlowRef).trim() !== String(existing.SalesFlowRef || "").trim()
  ) {
    await assertSalesFlowRefUnique(fields.SalesFlowRef, { excludeId: rcId });
  }

  const newRows = fields.RcData;
  const productMap = await loadProductMap(newRows);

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
          RcDate: fields.RcDate,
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
