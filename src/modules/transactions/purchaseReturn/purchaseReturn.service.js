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
  productRate,
  weightedAvgRate,
} from "../../../utils/stock.js";
import {
  assertSalesFlowRefUnique,
  assertSalesFlowRefsUniqueInList,
} from "../../../utils/salesFlowRef.js";
import { productIdFromRow as productIdOf } from "../../../utils/objectId.js";
import { loadAdministrativeStrict } from "../../../utils/assertAdminVoucherAccounts.js";
import { buildPurchaseReturnVoucher } from "../../../utils/buildPurchaseReturnVoucher.js";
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

/** Legacy stores "Damage"; older FE used "Damaged". */
const normalizeCondition = (value) => {
  const text = String(value ?? "").trim().toLowerCase();
  if (text === "damage" || text === "damaged") return "Damage";
  return "Fresh";
};

const isDamageLine = (row) => normalizeCondition(row?.Condition) === "Damage";

const lineRate = (row, product) => {
  const explicit = Number(row?.perBoxAmount ?? row?.rate);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  return productRate(product);
};

/** Create: check stock only — no TotalProduct / DamageProduct writes. */
const assertReturnStock = async (rows, Store, Location, productMap, session) => {
  const stockErrors = [];
  const withTotals = [];

  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    if (!product) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
    }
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
      { Product: product._id, ProductName: product._id, Store, Location },
      session,
    );
    const available = Number(existing?.TotalQuantity) || 0;
    if (!existing || available < calc.totalBoxes) {
      stockErrors.push({
        product: String(product._id),
        productId: String(product._id),
        productName: product.ProductName,
        available,
        tryingToDeduct: calc.totalBoxes,
        message: `${product.ProductName}: available ${available}, trying ${calc.totalBoxes}`,
      });
    }

    withTotals.push({
      ...row,
      totalBox: calc.totalBoxes,
      Condition: normalizeCondition(row.Condition),
    });
  }

  if (stockErrors.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.insufficientStockToReturn,
      { errors: stockErrors },
    );
  }

  return withTotals;
};

const applyDamageQty = async (
  { product, Store, Location, qty, rate, reverse = false },
  session,
) => {
  if (qty <= 0) return;
  const existing = await purchaseReturnRepository.findDamage(
    { ProductName: product._id, Store, Location },
    session,
  );

  if (!reverse) {
    if (!existing) {
      await purchaseReturnRepository.createDamage(
        {
          ProductName: product._id,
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
    await purchaseReturnRepository.updateDamageById(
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

  if (!existing) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.insufficientStockToReturn}: damage ${product.ProductName}`,
    );
  }
  const available = Number(existing.TotalQuantity) || 0;
  if (available < qty) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.insufficientStockToReturn}: damage ${product.ProductName}`,
    );
  }
  const newQty = available - qty;
  if (newQty <= 0) {
    await purchaseReturnRepository.deleteDamageById(existing._id, session);
    return;
  }
  const avgRate = Number(existing.AvgRate) || 0;
  await purchaseReturnRepository.updateDamageById(
    existing._id,
    {
      TotalQuantity: newQty,
      AvgRate: avgRate,
      Amount: newQty * avgRate,
    },
    session,
  );
};

/** Post: Fresh/Damage both leave TotalProduct; Damage also writes DamageProduct. */
const applyReturnStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    if (!product || !hasValidPacking(product)) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.rcProductPackingInvalid}: ${product?.ProductName || ""}`,
      );
    }

    const existing = await purchaseReturnRepository.findStock(
      { Product: product._id, ProductName: product._id, Store, Location },
      session,
    );
    const result = buildStockDecrement({ row, product, existing });
    if (!result.ok) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.insufficientStockToReturn,
        {
          errors: [
            {
              product: String(product._id),
              productId: String(product._id),
              productName: product.ProductName,
              available: result.oldQty || 0,
              tryingToDeduct: result.totalBoxes,
            },
          ],
        },
      );
    }
    await purchaseReturnRepository.updateStockById(
      result._id,
      result.data,
      session,
    );

    if (isDamageLine(row)) {
      await applyDamageQty(
        {
          product,
          Store,
          Location,
          qty: result.totalBoxes,
          rate: lineRate(row, product),
          reverse: false,
        },
        session,
      );
    }
  }
};

/** Unpost: restore TotalProduct; reverse DamageProduct for Damage lines. */
const restoreReturnStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    if (!product || !hasValidPacking(product)) continue;
    const existing = await purchaseReturnRepository.findStock(
      { Product: product._id, ProductName: product._id, Store, Location },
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

    if (isDamageLine(row)) {
      const calc = calcTotalBoxes(row, product);
      await applyDamageQty(
        {
          product,
          Store,
          Location,
          qty: calc.totalBoxes,
          rate: lineRate(row, product),
          reverse: true,
        },
        session,
      );
    }
  }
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
  // Create: stock availability check only (deduct happens on Post).
  const PurchaseReturnData = await assertReturnStock(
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

  const closeMonths =
    await purchaseReturnRepository.findUserCloseMonths(userId);
  if (isMonthClosed(data.PurchaseReturnDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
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

const postOneReturn = async ({ item, userId, closeMonths, session, admin }) => {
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

  const adminDoc = admin || (await loadAdministrativeStrict());
  const built = buildPurchaseReturnVoucher(purchaseReturn, adminDoc);

  const VoucherNumber = buildPurchaseReturnVoucherNumber(
    purchaseReturn.PurchaseReturn,
  );
  const VoucherDate =
    String(item.VoucherDate ?? "").trim() ||
    purchaseReturn.PurchaseReturnDate;

  const productMap = await loadProductMap(purchaseReturn.PurchaseReturnData);
  await applyReturnStock(
    purchaseReturn.PurchaseReturnData,
    purchaseReturn.Store,
    purchaseReturn.Location,
    productMap,
    session,
  );

  await purchaseReturnRepository.createVoucher(
    {
      VoucherType: item.VoucherType || "Prr",
      VoucherNumber,
      VoucherDate,
      Ref: purchaseReturn.PurchaseReturn,
      VoucharData: built.VoucharData,
      VoucherMainAccount: built.VoucherMainAccount,
      TotalDebit: built.TotalDebit,
      TotalCredit: built.TotalCredit,
      Remarks: built.Remarks || item.Remarks,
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

  const productMap = await loadProductMap(purchaseReturn.PurchaseReturnData);
  await restoreReturnStock(
    purchaseReturn.PurchaseReturnData,
    purchaseReturn.Store,
    purchaseReturn.Location,
    productMap,
    session,
  );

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
  const admin = await loadAdministrativeStrict();

  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await postOneReturn({
        item: data,
        userId,
        closeMonths,
        session,
        admin,
      });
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
  const admin = await loadAdministrativeStrict();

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
          admin,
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
  const raw = String(purchaseReturnId ?? "").trim();
  let purchaseReturn =
    await purchaseReturnRepository.findDetailedById(raw);
  if (!purchaseReturn && raw) {
    const byNumber =
      await purchaseReturnRepository.findByPurchaseReturnNumber(raw);
    if (byNumber?._id) {
      purchaseReturn = await purchaseReturnRepository.findDetailedById(
        byNumber._id,
      );
    }
  }
  if (!purchaseReturn) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseReturnNotFound);
  }
  return purchaseReturn;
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

      // Create does not deduct stock — delete must not restore.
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
