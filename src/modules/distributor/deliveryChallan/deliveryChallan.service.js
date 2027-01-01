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
} from "../../../utils/stock.js";
import {
  idOf,
  productIdFromRow as productIdOf,
} from "../../../utils/objectId.js";
import { sndPost } from "../../../utils/sndClient.js";
import { balanceKeyFilter } from "../../../utils/stockEngine.js";
import {
  isPclStore,
  monthRangeFromDate,
  monthStockShortfalls,
} from "../../../utils/monthStock.js";
import { stockFlowReportService } from "../../reports/stockReports/stockFlow/stockFlow.service.js";
import { distributorStockFlowReportService } from "../../reports/stockReports/distributorStockFlow/distributorStockFlow.service.js";
import StockModal from "../../../model/stock.model.js";
import {
  isClosedSaleOrderStatus,
  isDeliveredSaleOrderStatus,
  isPartialSaleOrderStatus,
  resolveSaleOrderDeliveryStatus,
  saleOrderQtyMatchesDc,
} from "../../../utils/saleOrderDeliveryStatus.js";
import { DeliveryChallanRepository } from "./deliveryChallan.repository.js";
import { distributorLedgerService } from "../saleInvoice/saleInvoice.service.js";
import { userStoreLocationAllowed } from "../../../utils/userStoreScope.js";

const deliveryChallanRepository = new DeliveryChallanRepository();

/** DC line qty for stock: DeliveredBox first, else carton/box/totalBox */
const stockRowOf = (row) => {
  const delivered = Number(row?.DeliveredBox);
  if (Number.isFinite(delivered) && delivered > 0) {
    return { ...row, carton: 0, box: 0, totalBox: delivered };
  }
  return row;
};

const loadProductMap = async (rows) => {
  const productIds = [...new Set(rows.map(productIdOf).filter(Boolean))];
  const products =
    await deliveryChallanRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.deliveryChallanProductNotFound,
    );
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

const minusStockLine = async ({ row, product, Store, Location }, session) => {
  if (!hasValidPacking(product)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.deliveryChallanProductPackingInvalid}: ${product.ProductName}`,
    );
  }

  const qtyRow = stockRowOf(row);
  const calc = calcTotalBoxes(qtyRow, product);
  if (calc.totalBoxes <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.deliveryChallanQtyRequired}: ${product.ProductName}`,
    );
  }

  const existing = await deliveryChallanRepository.findStock(
    {
      Product: product._id,
      ProductName: product.ProductName,
      Store,
      Location,
    },
    session,
  );
  const available = Number(existing?.TotalQuantity) || 0;

  if (!existing || available < calc.totalBoxes) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.deliveryChallanStockNotAvailable}: ${product.ProductName}. Required: ${calc.totalBoxes} boxes, Available: ${available}`,
    );
  }

  const result = buildStockDecrement({ row: qtyRow, product, existing });
  if (!result.ok) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.deliveryChallanStockNotAvailable}: ${product.ProductName}`,
    );
  }

  await deliveryChallanRepository.updateStockById(
    result._id,
    result.data,
    session,
  );
};

const addStockLine = async ({ row, product, Store, Location }, session) => {
  if (!hasValidPacking(product)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.deliveryChallanProductPackingInvalid}: ${product.ProductName}`,
    );
  }

  const qtyRow = stockRowOf(row);
  const calc = calcTotalBoxes(qtyRow, product);
  if (calc.totalBoxes <= 0) return;

  const existing = await deliveryChallanRepository.findStock(
    {
      Product: product._id,
      ProductName: product.ProductName,
      Store,
      Location,
    },
    session,
  );
  const result = buildStockUpsert({
    row: qtyRow,
    product,
    Store,
    Location,
    existing,
  });

  if (result.create) {
    await deliveryChallanRepository.createStock(result.data, session);
    return;
  }

  await deliveryChallanRepository.updateStockById(
    result._id,
    result.data,
    session,
  );
};

const qtyNumber = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** Same product on more than one DC row — required boxes are summed. */
const groupDcBoxes = (rows, productMap) => {
  const grouped = [];
  const indexByProduct = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const productId = productIdOf(row);
    const product = productMap.get(String(productId));
    const required = qtyNumber(calcTotalBoxes(stockRowOf(row), product).totalBoxes);
    if (indexByProduct.has(productId)) {
      grouped[indexByProduct.get(productId)].required += required;
      continue;
    }
    indexByProduct.set(productId, grouped.length);
    grouped.push({
      productId,
      productName: product?.ProductName || productId,
      required,
    });
  }
  return grouped;
};

const readTotalProductQty = async (productId, Store, Location, session) => {
  const filter = balanceKeyFilter({
    ProductName: productId,
    Store,
    Location,
  });
  if (!filter) return 0;
  const existing = await StockModal.collection.findOne(
    filter,
    session ? { session } : {},
  );
  return qtyNumber(existing?.TotalQuantity);
};

/**
 * Sales Invoice jaisa: DC date se month/year, us month ka remaining,
 * product id se compare. Month remaining aur TotalProduct dono cover karein
 * tabhi stock cut hota hai.
 */
const assertMonthStockForDc = async ({
  rows,
  productMap,
  Store,
  Location,
  DCDate,
  session,
}) => {
  const grouped = groupDcBoxes(rows, productMap);
  if (!grouped.length) return;
  const productIds = [
    ...new Set(
      grouped
        .map((item) => String(item.productId || "").trim())
        .filter(Boolean),
    ),
  ];
  if (!productIds.length) return;

  const storeId = idOf(Store);
  const locationId = idOf(Location);
  const { startDate, endDate } = monthRangeFromDate(DCDate);
  const store = await deliveryChallanRepository.findStoreById(storeId);
  if (!store) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.storeNotFound);
  }

  const reportFilters = {
    startDate,
    endDate,
    storeIds: [storeId],
    locationId,
    damage: "Fresh",
    productIds,
    remainingOnly: true,
  };
  const report = isPclStore(store)
    ? await distributorStockFlowReportService(reportFilters)
    : await stockFlowReportService(reportFilters);

  const remainingByProduct = new Map();
  for (const productId of productIds) {
    remainingByProduct.set(productId, 0);
    remainingByProduct.set(productId.toLowerCase(), 0);
  }
  for (const row of report?.rows || []) {
    if (String(row?.storeId || "") !== String(storeId)) continue;
    const remaining = qtyNumber(row.remainingBoxes);
    const productId = String(row.productId || "");
    remainingByProduct.set(productId, remaining);
    remainingByProduct.set(productId.toLowerCase(), remaining);
  }

  const totalQtyByProduct = new Map();
  for (const item of grouped) {
    totalQtyByProduct.set(
      item.productId,
      await readTotalProductQty(item.productId, storeId, locationId, session),
    );
  }

  const details = monthStockShortfalls({
    grouped,
    remainingByProduct,
    totalQtyByProduct,
  });
  if (details.length) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.insufficientMonthStock, {
      details,
    });
  }
};

const minusDcStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    await minusStockLine({ row, product, Store, Location }, session);
  }
};

const restoreDcStock = async (rows, Store, Location, productMap, session) => {
  for (const row of rows) {
    const product = productMap.get(productIdOf(row));
    await addStockLine({ row, product, Store, Location }, session);
  }
};

/** After DC Delivered: SO Delivered only when SO qty equals DC qty. */
const resolveSaleOrderStatusFromRemaining = (order, deliveredMap) =>
  resolveSaleOrderDeliveryStatus(order, deliveredMap);

const syncSaleOrderStatusFromDc = async (orderCodes, session, excludeId) => {
  if (!orderCodes.length) return;
  const orders = await deliveryChallanRepository.findSaleOrdersByCodes(
    orderCodes,
    session,
  );
  const dcDocs = await deliveryChallanRepository.findDcLinesByOrderCodes(
    orderCodes,
    session,
    excludeId,
  );
  const deliveredMap = deliveryChallanRepository.buildDeliveredMap(dcDocs);

  for (const order of orders) {
    if (isClosedSaleOrderStatus(order.PostStatus)) continue;
    const nextStatus = resolveSaleOrderStatusFromRemaining(order, deliveredMap);
    const current = String(order.PostStatus || "").trim();
    if (nextStatus === "Delivered" && isDeliveredSaleOrderStatus(current)) {
      continue;
    }
    if (
      nextStatus === "Partial Delivered" &&
      isPartialSaleOrderStatus(current)
    ) {
      continue;
    }
    if (current === nextStatus) continue;
    await deliveryChallanRepository.updateSaleOrderStatusByCode(
      order.OrderCode,
      nextStatus,
      session,
    );
  }
};

const orderCodesFromDcData = (dcData = []) => [
  ...new Set(
    dcData
      .map((row) => String(row?.Order || "").trim())
      .filter(Boolean),
  ),
];

export const createDeliveryChallanService = async (data, userId) => {
  const dist = await deliveryChallanRepository.findDistributorById(
    data.Distrbutor,
  );
  if (!dist) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }

  const orderCodes = orderCodesFromDcData(data.DCData);

  const session = await mongoose.startSession();
  try {
    let createdId;
    await session.withTransaction(async () => {
      if (orderCodes.length) {
        const orders =
          await deliveryChallanRepository.findSaleOrdersByCodes(
            orderCodes,
            session,
          );
        const found = new Set(orders.map((o) => o.OrderCode));
        for (const code of orderCodes) {
          if (!found.has(code)) {
            throw new AppError(
              HTTP_STATUS.NOT_FOUND,
              `${labels.saleOrderNotFound}: ${code}`,
            );
          }
        }

        for (const order of orders) {
          if (order.PostStatus === "Cancelled") {
            throw new AppError(
              HTTP_STATUS.BAD_REQUEST,
              `${labels.deliveryChallanCannotUseCancelledOrder}: ${order.OrderCode}`,
            );
          }
        }
      }

      const productMap = await loadProductMap(data.DCData);
      await assertMonthStockForDc({
        rows: data.DCData,
        productMap,
        Store: data.Store,
        Location: data.Location,
        DCDate: data.DCDate,
        session,
      });
      await minusDcStock(
        data.DCData,
        data.Store,
        data.Location,
        productMap,
        session,
      );

      const lastCode = await deliveryChallanRepository.findLastDcCode(session);
      const DCCode = getNextCode(lastCode);

      const created = await deliveryChallanRepository.create(
        {
          DCCode,
          DCData: data.DCData,
          Distrbutor: data.Distrbutor,
          DCDate: data.DCDate,
          PostStatus: "Pending",
          Location: data.Location,
          Store: data.Store,
          Invoice: data.Invoice || "",
          Transporter: data.Transporter,
          BiltyAmount: "",
          BiltyNumber: "",
          Biltytype: "",
          Status: data.Status || "",
          createdBy: userId,
        },
        session,
      );

      createdId = created._id;
    });

    return await deliveryChallanRepository.findDetailedById(createdId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.deliveryChallanAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const deliveryChallanListService = async (query = {}) => {
  const pageRaw = query.page;
  const limitRaw = query.limit;
  const hasPaging =
    pageRaw !== undefined &&
    pageRaw !== null &&
    String(pageRaw).trim() !== "" &&
    limitRaw !== undefined &&
    limitRaw !== null &&
    String(limitRaw).trim() !== "";

  // No page/limit → full list (sale invoice form needs DCData)
  if (!hasPaging) {
    return await deliveryChallanRepository.findAll();
  }

  return await deliveryChallanRepository.findPage({
    page: pageRaw,
    limit: limitRaw,
    search: query.search,
  });
};

export const deliveryChallanDeliveredByDistributorService = async (
  distributorId,
  access,
) => {
  const dist =
    await deliveryChallanRepository.findDistributorById(distributorId);
  if (!dist) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }
  const rows =
    await deliveryChallanRepository.findDeliveredByDistributor(distributorId);
  const visible = (Array.isArray(rows) ? rows : []).filter((dc) =>
    userStoreLocationAllowed(
      access,
      dc.Store,
      dc.Location,
      dc.Store,
    ),
  );

  const balanceByDate = new Map();
  for (const dc of visible) {
    const asOf = String(dc.DCDate || "").slice(0, 10);
    if (!asOf || balanceByDate.has(asOf)) continue;
    const ledger = await distributorLedgerService(distributorId, asOf);
    balanceByDate.set(asOf, ledger.totalBalance);
  }

  return visible.map((dc) => ({
    ...dc,
    ledgerBalance:
      balanceByDate.get(String(dc.DCDate || "").slice(0, 10)) ?? null,
  }));
};

export const deliveryChallanDetailService = async (deliveryChallanId) => {
  const doc =
    await deliveryChallanRepository.findDetailedById(deliveryChallanId);
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.deliveryChallanNotFound);
  }
  return doc;
};

export const stockForDeliveryService = async (storeId, locationId) => {
  const Store = String(storeId || "").trim();
  const Location = String(locationId || "").trim();
  if (!Store) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.deliveryChallanStoreRequired,
    );
  }
  if (!Location) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.deliveryChallanLocationRequired,
    );
  }

  const rows = await deliveryChallanRepository.findStocksByStoreLocation(
    Store,
    Location,
  );
  return rows.map((row) => ({
    Product: row.Product,
    ProductName: row.ProductName,
    Store: row.Store,
    Location: row.Location,
    TotalQuantity: Number(row.TotalQuantity) || 0,
  }));
};

export const openOrdersForDeliveryService = async (distributorId) => {
  const dist =
    await deliveryChallanRepository.findDistributorById(distributorId);
  if (!dist) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }

  const orders =
    await deliveryChallanRepository.findOpenSaleOrdersByDistributor(
      distributorId,
    );
  const orderCodes = orders.map((o) => o.OrderCode).filter(Boolean);
  const dcDocs =
    await deliveryChallanRepository.findDcLinesByOrderCodes(orderCodes);
  const deliveredMap = deliveryChallanRepository.buildDeliveredMap(dcDocs);

  // Sale Order qty === DC qty → hide. Mismatch stays on DC.
  return orders
    .map((order) => {
      if (saleOrderQtyMatchesDc(order, deliveredMap)) return null;
      const lines = (order.OrderData || [])
        .map((row, index) => {
          const remaining = deliveryChallanRepository.remainingForOrderLine(
            order.OrderCode,
            row,
            deliveredMap,
          );
          const ordered = Number(row.totalBox) || Number(row.BOX) || 0;
          const productId = String(row.product?._id || row.product || "");
          const delivered =
            deliveredMap.get(`${order.OrderCode}:${productId}`) || 0;
          if (delivered === ordered && remaining <= 0) return null;
          return {
            id: row.id ?? index + 1,
            product: row.product,
            Rate: row.Rate,
            carton: row.carton,
            box: row.box,
            BOX: row.BOX,
            totalBox: row.totalBox,
            GrossAmount: row.GrossAmount,
            netAmunt: row.netAmunt,
            ValueAfterDiscout: row.ValueAfterDiscout,
            OriginalRemainingBox: remaining,
            ReamingBox: remaining,
            Remaining: remaining,
          };
        })
        .filter(Boolean);

      if (!lines.length) return null;
      return {
        _id: order._id,
        OrderCode: order.OrderCode,
        OrderDate: order.OrderDate,
        PostStatus: order.PostStatus,
        TotalAmount: order.TotalAmount,
        lines,
      };
    })
    .filter(Boolean);
};

export const updateDeliveryChallanBiltyService = async (data) => {
  const transporterId = String(data.Transporter || "").trim();
  if (!transporterId) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.deliveryChallanTransporterRequired,
    );
  }

  const biltyNumber = String(data.BiltyNumber || "").trim();
  if (!biltyNumber) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.deliveryChallanBiltyNumberRequired,
    );
  }

  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const existing = await deliveryChallanRepository.findById(
        data.deliveryChallanId,
        session,
      );
      if (!existing) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.deliveryChallanNotFound,
        );
      }

      if (existing.PostStatus === "Cancelled") {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.deliveryChallanCannotAddBiltyCancelled,
        );
      }

      if (existing.PostStatus !== "Pending" && existing.PostStatus !== "Delivered") {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.deliveryChallanBiltyOnlyPending,
        );
      }

      await deliveryChallanRepository.updateBilty(
        data.deliveryChallanId,
        {
          Transporter: data.Transporter,
          BiltyAmount: data.BiltyAmount,
          BiltyNumber: biltyNumber,
          Biltytype: data.Biltytype,
          Status: data.Status,
        },
        session,
      );

      const orderCodes = orderCodesFromDcData(existing.DCData);
      await syncSaleOrderStatusFromDc(orderCodes, session);

      updatedId = existing._id;
    });

    return await deliveryChallanRepository.findDetailedById(updatedId);
  } finally {
    session.endSession();
  }
};

/** Pending/Delivered DC without bilty → Cancelled (UI: Mark as Pending) */
export const cancelDeliveryChallanService = async (data) => {
  const existing = await deliveryChallanRepository.findDetailedById(
    data.deliveryChallanId,
  );
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.deliveryChallanNotFound);
  }

  if (existing.PostStatus !== "Pending") {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.deliveryChallanCancelOnlyDelivered,
    );
  }

  const orderCodes = [
    ...new Set(
      (existing.DCData || [])
        .map((row) => String(row?.Order || "").trim())
        .filter(Boolean),
    ),
  ];

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const productMap = await loadProductMap(existing.DCData || []);
      await restoreDcStock(
        existing.DCData || [],
        existing.Store?._id || existing.Store,
        existing.Location?._id || existing.Location,
        productMap,
        session,
      );

      await deliveryChallanRepository.updateStatus(
        data.deliveryChallanId,
        "Cancelled",
        session,
      );

      await syncSaleOrderStatusFromDc(
        orderCodes,
        session,
        data.deliveryChallanId,
      );
    });

    return deliveryChallanRepository.findDetailedById(data.deliveryChallanId);
  } finally {
    session.endSession();
  }
};

/** Delete DC only while Pending. Stock taken at create is restored. */
export const deleteDeliveryChallanService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const existing = await deliveryChallanRepository.findById(
        data.deliveryChallanId,
        session,
      );
      if (!existing) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.deliveryChallanNotFound,
        );
      }

      if (existing.PostStatus !== "Pending") {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.deliveryChallanCannotDeleteNotPending,
        );
      }

      const orderCodes = [
        ...new Set(
          (existing.DCData || [])
            .map((row) => String(row?.Order || "").trim())
            .filter(Boolean),
        ),
      ];

      const productMap = await loadProductMap(existing.DCData || []);
      await restoreDcStock(
        existing.DCData || [],
        existing.Store?._id || existing.Store,
        existing.Location?._id || existing.Location,
        productMap,
        session,
      );

      await deliveryChallanRepository.deleteById(existing._id, session);
      deletedId = existing._id;

      await syncSaleOrderStatusFromDc(orderCodes, session, existing._id);
    });
    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

const isSndDistributorType = (type) => {
  const value = String(type || "")
    .trim()
    .toLowerCase();
  // Live rows use Distr / Dist / Distributor. Some older distributors
  // have an empty Type, so only Customer / Cust stay blocked.
  if (!value) return true;
  return value === "distr" || value === "distributor" || value === "dist";
};

const sndDcPayload = (record) => ({
  _id: idOf(record._id),
  DCCode: record.DCCode,
  DCDate: record.DCDate,
  Distrbutor: idOf(record.Distrbutor),
  Store: idOf(record.Store),
  Location: idOf(record.Location),
  PostStatus: "Send",
  DCData: (Array.isArray(record.DCData) ? record.DCData : []).map((row) => ({
    product: idOf(row.product),
    carton: Number(row.carton) || 0,
    box: Number(row.box) || 0,
    unit: Number(row.unit) || 0,
    Order: row.Order || "",
  })),
});

/** Manual DC send: ERP builds the SND payload and posts it. */
export const sendDeliveryChallanToSndService = async (deliveryChallanId) => {
  const existing =
    await deliveryChallanRepository.findDetailedById(deliveryChallanId);
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.deliveryChallanNotFound);
  }
  if (existing.PostStatus === "Cancelled") {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.deliveryChallanSndCancelled,
    );
  }
  if (existing.DCsend === true) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.deliveryChallanAlreadySentToSnd,
    );
  }
  if (!isSndDistributorType(existing.Distrbutor?.Type)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.deliveryChallanSndDistributorOnly,
    );
  }

  try {
    await sndPost("/PurchaseOrderDC", sndDcPayload(existing));
  } catch (error) {
    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      error?.message || labels.deliveryChallanSndSendFailed,
    );
  }

  await deliveryChallanRepository.markSentToSnd(deliveryChallanId);
  return deliveryChallanRepository.findDetailedById(deliveryChallanId);
};
