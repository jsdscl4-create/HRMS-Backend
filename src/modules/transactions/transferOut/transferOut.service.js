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
import { loadAdministrativeStrict } from "../../../utils/assertAdminVoucherAccounts.js";
import { buildTransferOutVoucher } from "../../../utils/buildTransferOutVoucher.js";
import { buildTransferOutVoucherNumber } from "../../../utils/voucherCode.js";
import {
  createTransferInFromTransferOut,
  deleteUnreceivedTransferInForOut,
  markTransferInReceivedNoStock,
} from "../transferIn/transferIn.service.js";
import { TransferOutRepository } from "./transferOut.repository.js";

const transferOutRepository = new TransferOutRepository();

const loadProductMap = async (rows) => {
  const productIds = [...new Set(rows.map(productIdOf).filter(Boolean))];
  const products = await transferOutRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

/** Persist canonical totalBox / unit from packing — never trust client-only totals. */
const normalizeTransferLines = (rows, productMap) =>
  (Array.isArray(rows) ? rows : []).map((row, index) => {
    const product = productMap.get(productIdOf(row));
    if (!product) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
    }
    const calc = calcTotalBoxes(row, product);
    if (calc.totalBoxes <= 0) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `Invalid quantity for product ${product.ProductName}`,
      );
    }
    const pcs = calc.pcsInBox > 0 ? calc.pcsInBox : 0;
    return {
      ...row,
      id: row.id ?? index + 1,
      product: product._id,
      carton: calc.ctn,
      box: calc.box,
      totalBox: calc.totalBoxes,
      unit: pcs > 0 ? calc.totalBoxes * pcs : Number(row.unit) || 0,
    };
  });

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

  const existing = await transferOutRepository.findStock(
    { Product: product._id, ProductName: product._id, Store, Location },
    session,
  );
  const available = Number(existing?.TotalQuantity) || 0;

  console.log("[transferOut minusStockLine]", {
    Product: String(product._id),
    ProductName: product.ProductName,
    Store: String(Store || ""),
    Location: String(Location || ""),
    required: calc.totalBoxes,
    available,
    stockDocId: existing?._id ? String(existing._id) : null,
  });

  if (!existing || available < calc.totalBoxes) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcStockNotAvailable}: ${product.ProductName}. Required: ${calc.totalBoxes} boxes, Available: ${available} (Store: ${Store}, Location: ${Location})`,
    );
  }

  const result = buildStockDecrement({ row, product, existing });
  if (!result.ok) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.rcStockNotAvailable}: ${product.ProductName}`,
    );
  }

  await transferOutRepository.updateStockById(result._id, result.data, session);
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

  const existing = await transferOutRepository.findStock(
    { Product: product._id, ProductName: product._id, Store, Location },
    session,
  );
  const result = buildStockUpsert({ row, product, Store, Location, existing });

  if (result.create) {
    await transferOutRepository.createStock(result.data, session);
    return;
  }

  await transferOutRepository.updateStockById(result._id, result.data, session);
};

const applyTransferStock = async (data, productMap, session) => {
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

    if (TransferType === "Internal Transfer") {
      // Internal: source minus only — destination stock lands on TI Receive
      await minusStockLine(
        { row, product, Store: StoreFrom, Location: LocationFrom },
        session,
      );
    } else {
      // External: LocationFrom/StoreFrom empty — stock leave from To warehouse
      await minusStockLine(
        { row, product, Store: StoreTo, Location: LocationTo },
        session,
      );
    }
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

    if (TransferType === "Internal Transfer") {
      // Always restore source
      await plusStockLine(
        { row, product, Store: StoreFrom, Location: LocationFrom },
        session,
      );
      // Legacy Internal create also plussed destination — reverse that too
      if (String(data.InternalStockMode || "") !== "sourceOnly") {
        await minusStockLine(
          { row, product, Store: StoreTo, Location: LocationTo },
          session,
        );
      }
    } else {
      await plusStockLine(
        { row, product, Store: StoreTo, Location: LocationTo },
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
      salesInvoice: data.salesInvoice || null,
    };
  }
  return {
    ...data,
    Account: data.Account || null,
    salesInvoice: data.salesInvoice || null,
  };
};

const buildTransferDoc = async ({ data, userId, transferCode, session }) => {
  const normalized = normalizeByType(data);
  const productMap = await loadProductMap(normalized.TransferData);
  const TransferData = normalizeTransferLines(
    normalized.TransferData,
    productMap,
  );
  const withLines = { ...normalized, TransferData };
  await applyTransferStock(withLines, productMap, session);

  return {
    ...withLines,
    TransferCode: transferCode,
    PostStatus: false,
    ...(withLines.TransferType === "Internal Transfer"
      ? { InternalStockMode: "sourceOnly" }
      : {}),
    createdBy: userId,
  };
};

export const createTransferOutService = async (data, userId) => {
  await assertSalesFlowRefUnique(data.SalesFlowRef);
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastCode =
        await transferOutRepository.findLastTransferCode(session);
      const TransferCode = getNextCode(lastCode);
      const doc = await buildTransferDoc({
        data,
        userId,
        transferCode: TransferCode,
        session,
      });
      created = await transferOutRepository.create(doc, userId, session);
    });

    return await transferOutRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.transferOutAlreadyExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkCreateTransferOutService = async (data, userId) => {
  const { transferOuts } = data;
  assertSalesFlowRefsUniqueInList(transferOuts.map((r) => r.SalesFlowRef));
  for (const row of transferOuts) {
    await assertSalesFlowRefUnique(row.SalesFlowRef);
  }
  const session = await mongoose.startSession();
  try {
    let createdIds = [];
    await session.withTransaction(async () => {
      let lastCode = await transferOutRepository.findLastTransferCode(session);
      const docs = [];

      for (const item of transferOuts) {
        lastCode = getNextCode(lastCode);
        const doc = await buildTransferDoc({
          data: item,
          userId,
          transferCode: lastCode,
          session,
        });
        docs.push(doc);
      }

      const created = await transferOutRepository.createMany(docs, session);
      createdIds = created.map((d) => d._id);
    });

    return await transferOutRepository.findDetailedByIds(createdIds);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.transferOutAlreadyExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

const postOneTransferOut = async ({
  item,
  userId,
  closeMonths,
  session,
  admin,
}) => {
  const transfer = await transferOutRepository.findById(
    item.transferOutId,
    session,
  );
  if (!transfer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferOutNotFound);
  }
  if (isRcPosted(transfer.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.transferOutAlreadyPosted,
    );
  }
  if (isMonthClosed(transfer.TransferOutDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }

  const adminDoc = admin || (await loadAdministrativeStrict());
  const built = buildTransferOutVoucher(transfer, adminDoc);

  const VoucherNumber = buildTransferOutVoucherNumber(transfer.TransferCode);
  const VoucherDate =
    String(item.VoucherDate ?? "").trim() || transfer.TransferOutDate;

  await transferOutRepository.createVoucher(
    {
      VoucherType: item.VoucherType || "ETO",
      VoucherNumber,
      VoucherDate,
      Ref: transfer.TransferCode,
      Type: transfer.TransferType,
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

  await transferOutRepository.updateById(
    transfer._id,
    {
      PostStatus: true,
      VoucherRef: VoucherNumber,
    },
    session,
  );

  // Internal: auto-create Transfer In
  if (String(transfer.TransferType || "").trim() === "Internal Transfer") {
    const transferIn = await createTransferInFromTransferOut(
      transfer,
      userId,
      session,
    );
    // Legacy TO already plussed destination on create — mark TI received, no stock
    if (
      transferIn &&
      String(transfer.InternalStockMode || "") !== "sourceOnly"
    ) {
      await markTransferInReceivedNoStock(transferIn._id, session);
    }
  }

  return transfer._id;
};

export const postTransferOutService = async (data, userId) => {
  const closeMonths = await transferOutRepository.findUserCloseMonths(userId);
  const admin = await loadAdministrativeStrict();
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await postOneTransferOut({
        item: data,
        userId,
        closeMonths,
        session,
        admin,
      });
    });
    return await transferOutRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.transferOutVoucherExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkPostTransferOutService = async (data, userId) => {
  const closeMonths = await transferOutRepository.findUserCloseMonths(userId);
  const admin = await loadAdministrativeStrict();
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const item of data.transferOuts) {
        const id = await postOneTransferOut({
          item,
          userId,
          closeMonths,
          session,
          admin,
        });
        ids.push(id);
      }
    });
    return await transferOutRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.transferOutVoucherExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

const unpostOneTransferOut = async ({ transferOutId, session }) => {
  const transfer = await transferOutRepository.findById(transferOutId, session);
  if (!transfer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferOutNotFound);
  }
  if (!isRcPosted(transfer.PostStatus)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.transferOutNotPosted);
  }

  const VoucherNumber =
    transfer.VoucherRef ||
    buildTransferOutVoucherNumber(transfer.TransferCode);

  // Drop linked TI first (blocks if sourceOnly + already received)
  await deleteUnreceivedTransferInForOut(transfer, session);

  await transferOutRepository.deleteVoucherByNumber(VoucherNumber, session);
  await transferOutRepository.updateById(
    transfer._id,
    {
      $set: { PostStatus: false },
      $unset: { VoucherRef: "" },
    },
    session,
  );

  return transfer._id;
};

export const unpostTransferOutService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await unpostOneTransferOut({
        transferOutId: data.transferOutId,
        session,
      });
    });
    return await transferOutRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkUnpostTransferOutService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const transferOutId of data.transferOutIds) {
        const id = await unpostOneTransferOut({ transferOutId, session });
        ids.push(id);
      }
    });
    return await transferOutRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const transferOutListService = async () => {
  return await transferOutRepository.findAll();
};

export const transferOutDetailService = async (transferOutId) => {
  const transfer = await transferOutRepository.findDetailedById(transferOutId);
  if (!transfer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferOutNotFound);
  }
  return transfer;
};

export const updateTransferOutService = async (data) => {
  const { transferOutId, ...fields } = data;
  const existing = await transferOutRepository.findById(transferOutId);
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferOutNotFound);
  }
  if (isRcPosted(existing.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.transferOutCannotUpdatePosted,
    );
  }

  const normalized = normalizeByType(fields);
  if (
    String(normalized.SalesFlowRef || "").trim() !==
    String(existing.SalesFlowRef || "").trim()
  ) {
    await assertSalesFlowRefUnique(normalized.SalesFlowRef, {
      excludeId: transferOutId,
    });
  }
  const oldProductMap = await loadProductMap(existing.TransferData || []);
  const newProductMap = await loadProductMap(normalized.TransferData);
  const TransferData = normalizeTransferLines(
    normalized.TransferData,
    newProductMap,
  );
  const withLines = { ...normalized, TransferData };

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await reverseTransferStock(existing, oldProductMap, session);
      await applyTransferStock(withLines, newProductMap, session);
      await transferOutRepository.updateById(
        transferOutId,
        {
          SalesFlowRef: withLines.SalesFlowRef,
          TransferOutDate: withLines.TransferOutDate,
          TransferType: withLines.TransferType,
          LocationFrom: withLines.LocationFrom,
          StoreFrom: withLines.StoreFrom,
          LocationTo: withLines.LocationTo,
          StoreTo: withLines.StoreTo,
          Account: withLines.Account,
          salesInvoice: withLines.salesInvoice,
          TransferData: withLines.TransferData,
          PostStatus: false,
          ...(withLines.TransferType === "Internal Transfer"
            ? { InternalStockMode: "sourceOnly" }
            : {}),
        },
        session,
      );
    });
    return await transferOutRepository.findDetailedById(transferOutId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.transferOutAlreadyExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteTransferOutService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const transfer = await transferOutRepository.findById(
        data.transferOutId,
        session,
      );
      if (!transfer) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transferOutNotFound);
      }
      if (isRcPosted(transfer.PostStatus)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.transferOutCannotDeletePosted,
        );
      }

      const productMap = await loadProductMap(transfer.TransferData || []);
      await reverseTransferStock(transfer, productMap, session);
      await transferOutRepository.deleteById(transfer._id, session);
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
