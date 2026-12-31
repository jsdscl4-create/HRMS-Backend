import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { getNextCode } from "../../../utils/nextCode.js";
import {
  calcTotalBoxes,
  hasValidPacking,
  isRcPosted,
  productRate,
  weightedAvgRate,
} from "../../../utils/stock.js";
import {
  addStockForLines,
  reduceStockForLines,
} from "../../../utils/stockApply.js";
import {
  assertSalesFlowRefUnique,
  assertSalesFlowRefsUniqueInList,
} from "../../../utils/salesFlowRef.js";
import { idHex, productIdFromRow as productIdOf } from "../../../utils/objectId.js";
import {
  assertAdminAccountsPresent,
  loadAdministrativeStrict,
  requireAdminAccount,
} from "../../../utils/assertAdminVoucherAccounts.js";
import { buildSalesReturnVoucher } from "../../../utils/buildSalesReturnVoucher.js";
import {
  buildSalesReturnRsoVoucherNumber,
  buildSalesReturnVoucherNumber,
} from "../../../utils/voucherCode.js";
import { SalesInvoiceReturnRepository } from "./saleInvoiceReturn.repository.js";

const salesInvoiceReturnRepository = new SalesInvoiceReturnRepository();

const loadProductMap = async (rows) => {
  const productIds = [...new Set(rows.map(productIdOf).filter(Boolean))];
  const products =
    await salesInvoiceReturnRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

/** Legacy stores "Damage"; older FE used "Damaged". Header-level for SR. */
const normalizeCondition = (value) => {
  const text = String(value ?? "").trim().toLowerCase();
  if (text === "damage" || text === "damaged") return "Damage";
  return "Fresh";
};

const isDamageCondition = (condition) =>
  normalizeCondition(condition) === "Damage";

const lineRate = (row, product) => {
  const explicit = Number(
    row?.rate ?? row?.perBoxAmount ?? row?.ValueExclGstperBox,
  );
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const tpSale = Number(product?.TPSale);
  if (Number.isFinite(tpSale) && tpSale > 0) return tpSale;
  return productRate(product);
};

const lineAmount = (row, product, qty) => {
  const net = Number(row?.netAmunt);
  if (Number.isFinite(net) && net !== 0) return net;
  return qty * lineRate(row, product);
};

const applyDamageQty = async (
  { product, Store, Location, qty, rate, amount, reverse = false },
  session,
) => {
  if (qty <= 0) return;
  const existing = await salesInvoiceReturnRepository.findDamage(
    { ProductName: product._id, Store, Location },
    session,
  );
  const amountDelta = Number.isFinite(amount) ? amount : qty * rate;

  if (!reverse) {
    if (!existing) {
      await salesInvoiceReturnRepository.createDamage(
        {
          ProductName: product._id,
          Store,
          Location,
          TotalQuantity: qty,
          AvgRate: rate,
          Amount: amountDelta,
        },
        session,
      );
      return;
    }
    const oldQty = Number(existing.TotalQuantity) || 0;
    const newQty = oldQty + qty;
    const newAvg = weightedAvgRate(oldQty, existing.AvgRate, qty, rate);
    const newAmount = (Number(existing.Amount) || 0) + amountDelta;
    await salesInvoiceReturnRepository.updateDamageById(
      existing._id,
      {
        TotalQuantity: newQty,
        AvgRate: newAvg,
        Amount: newAmount,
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
    await salesInvoiceReturnRepository.deleteDamageById(existing._id, session);
    return;
  }
  const avgRate = Number(existing.AvgRate) || 0;
  const newAmount = Math.max((Number(existing.Amount) || 0) - amountDelta, 0);
  await salesInvoiceReturnRepository.updateDamageById(
    existing._id,
    {
      TotalQuantity: newQty,
      AvgRate: avgRate,
      Amount: newAmount,
    },
    session,
  );
};

/** Create/update: packing + qty validation only — no stock writes. */
const assertReturnLines = async (rows, productMap) => {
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
    withTotals.push({
      ...row,
      totalBox: calc.totalBoxes,
    });
  }
  return withTotals;
};

/**
 * Post: Fresh → TotalProduct+ (shared stock engine); Damage → DamageProduct+.
 * Unpost: reverse with sufficiency checks.
 * Condition is header-level on Sales Invoice Return.
 */
const applySalesReturnStock = async (
  rows,
  Store,
  Location,
  productMap,
  condition,
  session,
  { reverse = false } = {},
) => {
  const damage = isDamageCondition(condition);
  if (damage) {
    for (const row of rows) {
      const product = productMap.get(productIdOf(row));
      if (!product || !hasValidPacking(product)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          `${labels.rcProductPackingInvalid}: ${product?.ProductName || ""}`,
        );
      }
      const calc = calcTotalBoxes(row, product);
      await applyDamageQty(
        {
          product,
          Store,
          Location,
          qty: calc.totalBoxes,
          rate: lineRate(row, product),
          amount: lineAmount(row, product, calc.totalBoxes),
          reverse,
        },
        session,
      );
    }
    return;
  }

  // Fresh: same TotalProduct path as PI / RC (addStock / reduceStock)
  const storeLocation = { Store, Location };
  const amountResolver = (row, product, totalBoxes) =>
    lineAmount(row, product, totalBoxes);
  if (!reverse) {
    await addStockForLines(rows, productMap, storeLocation, {
      session,
      amountResolver,
    });
  } else {
    await reduceStockForLines(rows, productMap, storeLocation, {
      session,
      amountResolver,
      useCurrentAvgRate: false,
    });
  }
};

const toIsDistributor = (value) =>
  value === true || value === "true" || value === 1 || value === "1";

const assertClientAndOrderBooker = async (data) => {
  const hasFlag =
    data.isDistributor !== undefined && data.isDistributor !== null;
  const resolved = await salesInvoiceReturnRepository.findClientById(
    data.Client,
    hasFlag ? toIsDistributor(data.isDistributor) : undefined,
  );
  if (!resolved?.client) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  }
  data.isDistributor = resolved.isDistributor;
  data.ClientModel = resolved.ClientModel;

  if (data.OrderBooker) {
    const orderBooker =
      await salesInvoiceReturnRepository.findOrderBookerById(data.OrderBooker);
    if (!orderBooker) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.orderBookerNotFound);
    }
  }
};

/** Create = document only (PostStatus false). Stock moves on post. */
const buildReturnDoc = async ({
  data,
  userId,
  salesReturnNumber,
}) => {
  await assertClientAndOrderBooker(data);

  const productMap = await loadProductMap(data.SalesData);
  const SalesData = await assertReturnLines(data.SalesData, productMap);

  return {
    ...data,
    SalesData,
    Condition: normalizeCondition(data.Condition ?? data.Damage),
    SalesReturnNumber: salesReturnNumber,
    PostStatus: false,
    createdBy: userId,
  };
};

export const createSalesInvoiceReturnService = async (data, userId) => {
  await assertSalesFlowRefUnique(data.SalesFlowRef);
  const closeMonths =
    await salesInvoiceReturnRepository.findUserCloseMonths(userId);
  if (isMonthClosed(data.SalesInvoiceReturnDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastCode =
        await salesInvoiceReturnRepository.findLastSalesReturnNumber(session);
      const SalesReturnNumber = getNextCode(lastCode);
      const doc = await buildReturnDoc({
        data,
        userId,
        salesReturnNumber: SalesReturnNumber,
      });
      created = await salesInvoiceReturnRepository.create(doc, userId, session);
    });

    return await salesInvoiceReturnRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceReturnAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkCreateSalesInvoiceReturnService = async (data, userId) => {
  const { salesInvoiceReturns } = data;
  assertSalesFlowRefsUniqueInList(
    salesInvoiceReturns.map((r) => r.SalesFlowRef),
  );
  for (const row of salesInvoiceReturns) {
    await assertSalesFlowRefUnique(row.SalesFlowRef);
  }

  const closeMonths =
    await salesInvoiceReturnRepository.findUserCloseMonths(userId);
  for (const item of salesInvoiceReturns) {
    if (isMonthClosed(item.SalesInvoiceReturnDate, closeMonths)) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
    }
  }

  const clientIds = [
    ...new Set(salesInvoiceReturns.map((r) => String(r.Client))),
  ];
  const clients =
    await salesInvoiceReturnRepository.findClientsByIds(clientIds);
  if (clients.length !== clientIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  }

  const session = await mongoose.startSession();
  try {
    let createdIds = [];
    await session.withTransaction(async () => {
      let lastCode =
        await salesInvoiceReturnRepository.findLastSalesReturnNumber(session);
      const docs = [];

      for (const item of salesInvoiceReturns) {
        lastCode = getNextCode(lastCode);
        const doc = await buildReturnDoc({
          data: item,
          userId,
          salesReturnNumber: lastCode,
        });
        docs.push(doc);
      }

      const created = await salesInvoiceReturnRepository.createMany(
        docs,
        session,
      );
      createdIds = created.map((d) => d._id);
    });

    return await salesInvoiceReturnRepository.findDetailedByIds(createdIds);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceReturnAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateSalesInvoiceReturnService = async (data) => {
  const { salesInvoiceReturnId, ...fields } = data;
  const existing =
    await salesInvoiceReturnRepository.findById(salesInvoiceReturnId);
  if (!existing) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.salesInvoiceReturnNotFound,
    );
  }
  if (isRcPosted(existing.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceReturnCannotUpdatePosted,
    );
  }

  await assertClientAndOrderBooker(fields);
  if (
    fields.SalesFlowRef !== undefined &&
    String(fields.SalesFlowRef).trim() !==
      String(existing.SalesFlowRef || "").trim()
  ) {
    await assertSalesFlowRefUnique(fields.SalesFlowRef, {
      excludeId: salesInvoiceReturnId,
    });
  }

  const productMap = await loadProductMap(fields.SalesData);
  const SalesData = await assertReturnLines(fields.SalesData, productMap);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // Draft only — no stock move until post.
      await salesInvoiceReturnRepository.updateById(
        salesInvoiceReturnId,
        {
          Client: fields.Client,
          OrderBooker: fields.OrderBooker,
          Store: fields.Store,
          Location: fields.Location,
          SalesInvoiceReturnDate: fields.SalesInvoiceReturnDate,
          SalesFlowRef: fields.SalesFlowRef,
          SalesData,
          Condition: normalizeCondition(fields.Condition ?? fields.Damage),
          PostStatus: false,
        },
        session,
      );
    });

    return await salesInvoiceReturnRepository.findDetailedById(
      salesInvoiceReturnId,
    );
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceReturnAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const salesInvoiceReturnListService = async () => {
  return await salesInvoiceReturnRepository.findAll();
};

export const salesInvoiceReturnDetailService = async (salesInvoiceReturnId) => {
  const raw = String(salesInvoiceReturnId ?? "").trim();
  let doc = await salesInvoiceReturnRepository.findDetailedById(raw);
  // Report voucher links open /SalesReturnInvoiceView/{SalesReturnNumber}.
  if (!doc && raw) {
    const byNumber =
      await salesInvoiceReturnRepository.findBySalesReturnNumber(raw);
    if (byNumber?._id) {
      doc = await salesInvoiceReturnRepository.findDetailedById(byNumber._id);
    }
  }
  if (!doc) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.salesInvoiceReturnNotFound,
    );
  }
  // Legacy posted rows may lack VoucherRef; mirror unpost fallback for View Voucher.
  if (
    isRcPosted(doc.PostStatus) &&
    !String(doc.VoucherRef ?? "").trim() &&
    String(doc.SalesReturnNumber ?? "").trim()
  ) {
    doc.VoucherRef = buildSalesReturnVoucherNumber(doc.SalesReturnNumber);
  }
  return doc;
};

/** RSO stub on post — Costing Create sets FG / COS amounts later. */
const createSalesReturnRsoStub = async (doc, admin, userId, session) => {
  const finishedGoods = requireAdminAccount(
    admin,
    "finishedGoods",
    "Finished Goods",
  );
  const costOfSales = requireAdminAccount(
    admin,
    "costOfGoodsSold",
    "Cost of Goods Sold",
  );
  assertAdminAccountsPresent(admin, [
    finishedGoods.missing,
    costOfSales.missing,
  ].filter(Boolean));

  const storeId = idHex(doc.Store) || undefined;
  const rsoNumber = buildSalesReturnRsoVoucherNumber(doc.SalesReturnNumber);
  const rowStore = storeId ? { store: storeId } : {};

  await salesInvoiceReturnRepository.createVoucher(
    {
      VoucherType: "RSO",
      VoucherNumber: rsoNumber,
      VoucherDate: doc.SalesInvoiceReturnDate,
      Ref: doc.SalesReturnNumber,
      status: true,
      TotalDebit: 0,
      TotalCredit: 0,
      Remarks: `Sales Return Cost ${doc.SalesReturnNumber}`.trim(),
      VoucharData: [
        {
          Account: finishedGoods.id,
          Debit: 0,
          Credit: 0,
          ...rowStore,
        },
        {
          Account: costOfSales.id,
          Debit: 0,
          Credit: 0,
          ...rowStore,
        },
      ],
      createdBy: userId,
    },
    session,
  );
  return rsoNumber;
};

const deleteSalesReturnCostVouchers = async (salesReturnNumber, session) => {
  const code = String(salesReturnNumber ?? "").trim();
  if (!code) return;
  for (const number of [
    buildSalesReturnRsoVoucherNumber(code),
    `CoR${code}`,
    `COR${code}`,
  ]) {
    await salesInvoiceReturnRepository.deleteVoucherByNumber(number, session);
  }
};

const postOneSalesInvoiceReturn = async ({
  item,
  userId,
  closeMonths,
  session,
  admin,
}) => {
  const doc = await salesInvoiceReturnRepository.findById(
    item.salesInvoiceReturnId,
    session,
  );
  if (!doc) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.salesInvoiceReturnNotFound,
    );
  }
  if (isRcPosted(doc.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceReturnAlreadyPosted,
    );
  }
  if (isMonthClosed(doc.SalesInvoiceReturnDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }

  const adminDoc = admin || (await loadAdministrativeStrict());
  const built = buildSalesReturnVoucher(doc, adminDoc);

  const VoucherNumber = buildSalesReturnVoucherNumber(doc.SalesReturnNumber);
  const VoucherDate =
    String(item.VoucherDate ?? "").trim() || doc.SalesInvoiceReturnDate;

  const productMap = await loadProductMap(doc.SalesData || []);
  await applySalesReturnStock(
    doc.SalesData || [],
    doc.Store,
    doc.Location,
    productMap,
    doc.Condition,
    session,
    { reverse: false },
  );

  await salesInvoiceReturnRepository.createVoucher(
    {
      VoucherType: item.VoucherType || "SR",
      VoucherNumber,
      VoucherDate,
      Ref: doc.SalesReturnNumber,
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

  // RSO entry on post; Costing Create fills amounts
  await createSalesReturnRsoStub(doc, adminDoc, userId, session);

  await salesInvoiceReturnRepository.updateById(
    doc._id,
    {
      PostStatus: true,
      VoucherRef: VoucherNumber,
    },
    session,
  );

  return doc._id;
};

const unpostOneSalesInvoiceReturn = async ({
  salesInvoiceReturnId,
  session,
}) => {
  const doc = await salesInvoiceReturnRepository.findById(
    salesInvoiceReturnId,
    session,
  );
  if (!doc) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.salesInvoiceReturnNotFound,
    );
  }
  if (!isRcPosted(doc.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceReturnNotPosted,
    );
  }

  const VoucherNumber =
    doc.VoucherRef ||
    buildSalesReturnVoucherNumber(doc.SalesReturnNumber);

  const productMap = await loadProductMap(doc.SalesData || []);
  await applySalesReturnStock(
    doc.SalesData || [],
    doc.Store,
    doc.Location,
    productMap,
    doc.Condition,
    session,
    { reverse: true },
  );

  await salesInvoiceReturnRepository.deleteVoucherByNumber(
    VoucherNumber,
    session,
  );
  await deleteSalesReturnCostVouchers(doc.SalesReturnNumber, session);
  // $unset VoucherRef (do not set null) — unique sparse index rejects multiple nulls
  await salesInvoiceReturnRepository.updateById(
    doc._id,
    {
      $set: { PostStatus: false },
      $unset: { VoucherRef: "" },
    },
    session,
  );

  return doc._id;
};

export const postSalesInvoiceReturnService = async (data, userId) => {
  const closeMonths =
    await salesInvoiceReturnRepository.findUserCloseMonths(userId);
  const admin = await loadAdministrativeStrict();
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await postOneSalesInvoiceReturn({
        item: data,
        userId,
        closeMonths,
        session,
        admin,
      });
    });
    return await salesInvoiceReturnRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceReturnVoucherExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkPostSalesInvoiceReturnService = async (data, userId) => {
  const closeMonths =
    await salesInvoiceReturnRepository.findUserCloseMonths(userId);
  const admin = await loadAdministrativeStrict();
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const item of data.salesInvoiceReturns) {
        const id = await postOneSalesInvoiceReturn({
          item,
          userId,
          closeMonths,
          session,
          admin,
        });
        ids.push(id);
      }
    });
    return await salesInvoiceReturnRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.salesInvoiceReturnVoucherExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const unpostSalesInvoiceReturnService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let id;
    await session.withTransaction(async () => {
      id = await unpostOneSalesInvoiceReturn({
        salesInvoiceReturnId: data.salesInvoiceReturnId,
        session,
      });
    });
    return await salesInvoiceReturnRepository.findDetailedById(id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkUnpostSalesInvoiceReturnService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let ids = [];
    await session.withTransaction(async () => {
      for (const salesInvoiceReturnId of data.salesInvoiceReturnIds) {
        const id = await unpostOneSalesInvoiceReturn({
          salesInvoiceReturnId,
          session,
        });
        ids.push(id);
      }
    });
    return await salesInvoiceReturnRepository.findDetailedByIds(ids);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteSalesInvoiceReturnService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const salesReturn = await salesInvoiceReturnRepository.findById(
        data.salesInvoiceReturnId,
        session,
      );
      if (!salesReturn) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.salesInvoiceReturnNotFound,
        );
      }
      if (isRcPosted(salesReturn.PostStatus)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.salesInvoiceReturnCannotDeletePosted,
        );
      }

      // Draft only — stock was never applied on create.
      await salesInvoiceReturnRepository.deleteById(salesReturn._id, session);
      deletedId = salesReturn._id;
    });
    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};
