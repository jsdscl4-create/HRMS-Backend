import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { buildPurchaseReturnCodes } from "../../../utils/purchaseReturnCode.js";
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
import { buildPurchaseReturnVoucherNumber } from "../../../utils/voucherCode.js";
import { PurchaseReturnRepository } from "./purchaseReturn.repository.js";

const purchaseReturnRepository = new PurchaseReturnRepository();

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
    { Product: product._id, ProductName: product.ProductName, Store, Location },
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

const buildReturnDoc = async ({
  data,
  userId,
  vendor,
  lastReturnCode,
  session,
}) => {
  if (data.purchase) {
    const purchaseInvoice =
      await purchaseReturnRepository.findPurchaseInvoiceById(data.purchase);
    if (!purchaseInvoice) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseInvoiceNotFound);
    }
  }

  const productMap = await loadProductMap(data.PurchaseReturnData);
  const PurchaseReturnData = await reverseReturnStock(
    data.PurchaseReturnData,
    data.Store,
    data.Location,
    productMap,
    session,
  );
  const codes = buildPurchaseReturnCodes(vendor.code, lastReturnCode);

  return {
    doc: {
      ...data,
      PurchaseReturnData,
      ...codes,
      VendorCode: vendor.code,
      PostStatus: false,
      createdBy: userId,
    },
    returnCode: codes.returnCode,
  };
};

export const createPurchaseReturnService = async (data, userId) => {
  await assertSalesFlowRefUnique(data.SalesFlowRef);
  const vendor = await purchaseReturnRepository.findVendorById(data.Vendor);
  if (!vendor) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);
  }

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastReturnCode =
        await purchaseReturnRepository.findLastReturnCode(
          data.Vendor,
          session,
        );
      const { doc } = await buildReturnDoc({
        data,
        userId,
        vendor,
        lastReturnCode,
        session,
      });
      created = await purchaseReturnRepository.create(doc, userId, session);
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

// sab returns ek saath; koi ek fail to koi save nahi
export const bulkCreatePurchaseReturnService = async (data, userId) => {
  const { purchaseReturns } = data;
  assertSalesFlowRefsUniqueInList(
    purchaseReturns.map((r) => r.SalesFlowRef),
  );
  for (const row of purchaseReturns) {
    await assertSalesFlowRefUnique(row.SalesFlowRef);
  }

  const vendorIds = [...new Set(purchaseReturns.map((r) => String(r.Vendor)))];
  const vendors = await purchaseReturnRepository.findVendorsByIds(vendorIds);
  if (vendors.length !== vendorIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);
  }
  const vendorMap = new Map(vendors.map((v) => [String(v._id), v]));

  const purchaseIds = [
    ...new Set(
      purchaseReturns.map((r) => r.purchase).filter(Boolean).map(String),
    ),
  ];
  if (purchaseIds.length) {
    const purchases =
      await purchaseReturnRepository.findPurchaseInvoicesByIds(purchaseIds);
    if (purchases.length !== purchaseIds.length) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseInvoiceNotFound);
    }
  }

  const session = await mongoose.startSession();
  try {
    let createdIds = [];
    await session.withTransaction(async () => {
      const lastCodeByVendor = new Map();
      for (const vendorId of vendorIds) {
        const last = await purchaseReturnRepository.findLastReturnCode(
          vendorId,
          session,
        );
        lastCodeByVendor.set(vendorId, last);
      }

      const docs = [];
      for (let i = 0; i < purchaseReturns.length; i += 1) {
        const item = purchaseReturns[i];
        const vendorKey = String(item.Vendor);
        const vendor = vendorMap.get(vendorKey);
        const { doc, returnCode } = await buildReturnDoc({
          data: item,
          userId,
          vendor,
          lastReturnCode: lastCodeByVendor.get(vendorKey),
          session,
        });
        lastCodeByVendor.set(vendorKey, returnCode);
        docs.push(doc);
      }

      const created = await purchaseReturnRepository.createMany(docs, session);
      createdIds = created.map((d) => d._id);
    });

    return await purchaseReturnRepository.findDetailedByIds(createdIds);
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

const postOneReturn = async ({ item, userId, closeMonths, session }) => {
  const purchaseReturn = await purchaseReturnRepository.findById(
    item.purchaseReturnId,
    session,
  );
  if (!purchaseReturn) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseReturnNotFound);
  }
  if (isRcPosted(purchaseReturn.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.purchaseReturnAlreadyPosted,
    );
  }
  if (isMonthClosed(purchaseReturn.PurchaseReturnDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }

  const VoucherNumber = buildPurchaseReturnVoucherNumber(
    purchaseReturn.PurchaseReturn,
  );
  const VoucherDate =
    String(item.VoucherDate ?? "").trim() ||
    purchaseReturn.PurchaseReturnDate;

  await purchaseReturnRepository.createVoucher(
    {
      VoucherType: item.VoucherType || "Prr",
      VoucherNumber,
      VoucherDate,
      Ref: purchaseReturn.PurchaseReturn,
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

  await purchaseReturnRepository.updateById(
    purchaseReturn._id,
    {
      PostStatus: true,
      VoucherRef: VoucherNumber,
    },
    session,
  );

  return purchaseReturn._id;
};

const unpostOneReturn = async ({ purchaseReturnId, session }) => {
  const purchaseReturn = await purchaseReturnRepository.findById(
    purchaseReturnId,
    session,
  );
  if (!purchaseReturn) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseReturnNotFound);
  }
  if (!isRcPosted(purchaseReturn.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.purchaseReturnNotPosted,
    );
  }

  const VoucherNumber =
    purchaseReturn.VoucherRef ||
    buildPurchaseReturnVoucherNumber(purchaseReturn.PurchaseReturn);

  await purchaseReturnRepository.deleteVoucherByNumber(VoucherNumber, session);
  // $unset VoucherRef (do not set null) — unique sparse index rejects multiple nulls
  await purchaseReturnRepository.updateById(
    purchaseReturn._id,
    {
      $set: { PostStatus: false },
      $unset: { VoucherRef: "" },
    },
    session,
  );

  return purchaseReturn._id;
};

export const postPurchaseReturnService = async (data, userId) => {
  const closeMonths =
    await purchaseReturnRepository.findUserCloseMonths(userId);

  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await postOneReturn({ item: data, userId, closeMonths, session });
    });
    return await purchaseReturnRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.purchaseReturnVoucherExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkPostPurchaseReturnService = async (data, userId) => {
  const closeMonths =
    await purchaseReturnRepository.findUserCloseMonths(userId);

  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const item of data.purchaseReturns) {
        const id = await postOneReturn({
          item,
          userId,
          closeMonths,
          session,
        });
        ids.push(id);
      }
    });
    return await purchaseReturnRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.purchaseReturnVoucherExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const unpostPurchaseReturnService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await unpostOneReturn({
        purchaseReturnId: data.purchaseReturnId,
        session,
      });
    });
    return await purchaseReturnRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkUnpostPurchaseReturnService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const purchaseReturnId of data.purchaseReturnIds) {
        const id = await unpostOneReturn({ purchaseReturnId, session });
        ids.push(id);
      }
    });
    return await purchaseReturnRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const purchaseReturnListService = async () => {
  return await purchaseReturnRepository.findAll();
};

export const purchaseReturnDetailService = async (purchaseReturnId) => {
  const purchaseReturn =
    await purchaseReturnRepository.findDetailedById(purchaseReturnId);
  if (!purchaseReturn) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseReturnNotFound);
  }
  return purchaseReturn;
};

const restoreReturnStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    if (!product || !hasValidPacking(product)) continue;
    const existing = await purchaseReturnRepository.findStock(
      { Product: product._id, ProductName: product.ProductName, Store, Location },
      session,
    );
    const result = buildStockUpsert({
      row,
      product,
      Store,
      Location,
      existing,
    });
    if (result.create) {
      await purchaseReturnRepository.createStock(result.data, session);
    } else {
      await purchaseReturnRepository.updateStockById(
        result._id,
        result.data,
        session,
      );
    }
  }
};

export const deletePurchaseReturnService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const purchaseReturn = await purchaseReturnRepository.findById(
        data.purchaseReturnId,
        session,
      );
      if (!purchaseReturn) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseReturnNotFound);
      }
      if (isRcPosted(purchaseReturn.PostStatus)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.purchaseReturnCannotDeletePosted,
        );
      }

      const productMap = await loadProductMap(purchaseReturn.PurchaseReturnData);
      await restoreReturnStock(
        purchaseReturn.PurchaseReturnData,
        purchaseReturn.Store,
        purchaseReturn.Location,
        productMap,
        session,
      );
      await purchaseReturnRepository.deleteById(purchaseReturn._id, session);
      deletedId = purchaseReturn._id;
    });
    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};
