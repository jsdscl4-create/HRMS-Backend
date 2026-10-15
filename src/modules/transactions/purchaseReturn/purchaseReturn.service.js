import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { buildPurchaseReturnCodes } from "../../../utils/purchaseReturnCode.js";
import {
  buildStockDecrement,
  calcTotalBoxes,
  hasValidPacking,
} from "../../../utils/stock.js";
import { PurchaseReturnRepository } from "./purchaseReturn.repository.js";

const purchaseReturnRepository = new PurchaseReturnRepository();

const productIdOf = (row) => String(row?.product?._id || row?.product || "");

const loadProductMap = async (rows) => {
  const productIds = [...new Set(rows.map(productIdOf).filter(Boolean))];
  const products = await purchaseReturnRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

// PurchaseReturnData: totalBoxes = (carton × BoxinCarton) + box
// pehle calculate + stock check, phir minus
const reverseStockLine = async ({ row, product, Store, Location }, session) => {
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

  const existing = await purchaseReturnRepository.findStock(
    { Product: product._id, Store, Location },
    session,
  );
  const available = Number(existing?.TotalQuantity) || 0;

  if (!existing || available < calc.totalBoxes) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcStockNotAvailable}: ${product.ProductName}. Required: ${calc.totalBoxes} boxes (carton ${calc.ctn} × ${calc.boxInCtn} + box ${calc.box}), Available: ${available}`,
    );
  }

  const result = buildStockDecrement({ row, product, existing });
  if (!result.ok) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcStockNotAvailable}: ${product.ProductName}`,
    );
  }

  await purchaseReturnRepository.updateStockById(
    result._id,
    result.data,
    session,
  );

  return calc.totalBoxes;
};

const reverseReturnStock = async (rows, Store, Location, productMap, session) => {
  const withTotals = [];
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    const totalBox = await reverseStockLine(
      { row, product, Store, Location },
      session,
    );
    withTotals.push({ ...row, totalBox });
  }
  return withTotals;
};

export const createPurchaseReturnService = async (data, userId) => {
  const vendor = await purchaseReturnRepository.findVendorById(data.Vendor);
  if (!vendor) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);
  }

  if (data.purchase) {
    const purchaseInvoice =
      await purchaseReturnRepository.findPurchaseInvoiceById(data.purchase);
    if (!purchaseInvoice) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseInvoiceNotFound);
    }
  }

  const productMap = await loadProductMap(data.PurchaseReturnData);

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      // create: carton/box calculate → stock check → minus; PostStatus hamesha false
      const PurchaseReturnData = await reverseReturnStock(
        data.PurchaseReturnData,
        data.Store,
        data.Location,
        productMap,
        session,
      );

      const lastReturnCode =
        await purchaseReturnRepository.findLastReturnCode(
          data.Vendor,
          session,
        );
      const codes = buildPurchaseReturnCodes(vendor.code, lastReturnCode);

      created = await purchaseReturnRepository.create(
        {
          ...data,
          PurchaseReturnData,
          ...codes,
          VendorCode: vendor.code,
          PostStatus: false,
        },
        userId,
        session,
      );
    });

    return await purchaseReturnRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.purchaseReturnAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};
