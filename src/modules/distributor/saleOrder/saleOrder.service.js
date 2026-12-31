import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import {
  assertSaleOrderProcessCredit,
  checkCreditLimit,
  distributorAgingAmount,
} from "../../../utils/distributorCredit.js";
import { getNextCode } from "../../../utils/nextCode.js";
import { canUpdateSaleOrderStatus } from "../../../utils/saleOrderStatusChange.js";
import { loadUserAccess } from "../../../utils/userAccess.js";
import {
  assertDistributorInUserCity,
  distributorIdsForUserCity,
} from "../../../utils/userCityScope.js";
import { SaleOrderRepository } from "./saleOrder.repository.js";

const saleOrderRepository = new SaleOrderRepository();

const sumOrderAmount = (orderData = []) =>
  (orderData || []).reduce(
    (sum, row) => sum + (Number(row?.ValueAfterDiscout) || 0),
    0,
  );

const resolveTotalAmount = (data) => {
  const fromBody = Number(data.TotalAmount);
  if (Number.isFinite(fromBody) && fromBody > 0) return fromBody;
  return sumOrderAmount(data.OrderData);
};

const isSndProduct = (product) => {
  const flag = product?.isForSND;
  return flag === true || flag === "true" || flag === 1 || flag === "1";
};

const assertSaleOrderSndProducts = async (orderData = []) => {
  const productIds = [
    ...new Set(
      (orderData || [])
        .map((row) => String(row?.product?._id ?? row?.product ?? "").trim())
        .filter(Boolean),
    ),
  ];
  const products = await saleOrderRepository.findProductsByIds(productIds);
  const byId = new Map(products.map((product) => [String(product._id), product]));
  const blocked = productIds.some((id) => !isSndProduct(byId.get(id)));
  if (!productIds.length || blocked) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.saleOrderSndProductRequired,
    );
  }
};

export const createSaleOrderService = async (data, userId) => {
  const dist = await saleOrderRepository.findDistributorById(data.Distrbutor);
  if (!dist) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }
  await assertDistributorInUserCity(dist, await loadUserAccess(userId));

  await assertSaleOrderSndProducts(data.OrderData);

  // Credit / aging is enforced on Process only — create stays open.
  const total = resolveTotalAmount(data);
  const session = await mongoose.startSession();
  try {
    let createdId;
    await session.withTransaction(async () => {
      const lastCode = await saleOrderRepository.findLastOrderCode(session);
      const OrderCode = getNextCode(lastCode);

      const created = await saleOrderRepository.create(
        {
          OrderCode,
          OrderData: data.OrderData,
          latitude: data.latitude || "",
          longitude: data.longitude || "",
          Distrbutor: data.Distrbutor,
          OrderDate: data.OrderDate,
          PostStatus: data.PostStatus || "Accepted",
          TotalAmount: total,
          Remarks: data.Remarks || "",
          CleareDetail: data.CleareDetail || "",
          FromSNd: data.FromSNd || "",
          type: data.type || "",
          createdBy: userId,
        },
        session,
      );
      createdId = created._id;
    });

    return await saleOrderRepository.findDetailedById(createdId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.saleOrderAlreadyExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const saleOrderListService = async (query = {}, user) => {
  const pageRaw = query.page;
  const limitRaw = query.limit;
  const hasPaging =
    pageRaw !== undefined &&
    pageRaw !== null &&
    String(pageRaw).trim() !== "" &&
    limitRaw !== undefined &&
    limitRaw !== null &&
    String(limitRaw).trim() !== "";
  const distributorIds = await distributorIdsForUserCity(user);

  // No page/limit → full list (order management needs OrderData)
  if (!hasPaging) {
    return await saleOrderRepository.findAll(distributorIds);
  }

  return await saleOrderRepository.findPage({
    page: pageRaw,
    limit: limitRaw,
    search: query.search,
    distributorIds,
  });
};

export const saleOrderDetailService = async (saleOrderId, user) => {
  const doc = await saleOrderRepository.findDetailedById(saleOrderId);
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.saleOrderNotFound);
  }
  const distId = doc.Distrbutor?._id ?? doc.Distrbutor;
  const dist =
    doc.Distrbutor && typeof doc.Distrbutor === "object" && doc.Distrbutor.City
      ? doc.Distrbutor
      : distId
        ? await saleOrderRepository.findDistributorById(distId)
        : null;
  await assertDistributorInUserCity(dist, user);
  return doc;
};

export const updateSaleOrderStatusService = async (data) => {
  const existing = await saleOrderRepository.findDetailedById(data.saleOrderId);
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.saleOrderNotFound);
  }

  const current = String(existing.PostStatus || "").trim();
  const next = String(data.PostStatus || "").trim();

  // Accepted → Process | Cancelled. Process / Partial Delivered → Off.
  const allowed = canUpdateSaleOrderStatus(current, next);

  if (!allowed) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      current === "Accepted" || current === "Process"
        ? labels.saleOrderStatusInvalid
        : labels.saleOrderStatusLocked,
    );
  }

  // Process: available-limit / negative-ledger room + overdue (always) +
  // checkCreditLimit when dist.checkCredit (old UpdateOrderStatus parity).
  if (next === "Process") {
    const distId =
      existing.Distrbutor?._id ?? existing.Distrbutor ?? null;
    const dist = distId
      ? await saleOrderRepository.findDistributorById(distId)
      : null;
    if (!dist) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
    }
    const total =
      Number(existing.TotalAmount) || sumOrderAmount(existing.OrderData);
    const gate = await assertSaleOrderProcessCredit(
      dist,
      total,
      existing.OrderDate,
    );
    if (!gate.allowed) {
      throw new AppError(
        HTTP_STATUS.FORBIDDEN,
        gate.reasons?.[0] || labels.creditLimitExceeded,
        {
          reasons: gate.reasons,
          availableLimit: gate.availableLimit,
          ledgerRoom: gate.ledgerRoom,
          overdue: gate.overdue,
          pending: gate.credit?.pending,
          daysUsed: gate.credit?.daysUsed,
          creditDays: gate.credit?.creditDays,
          advance: gate.credit?.advance,
        },
      );
    }
  }

  await saleOrderRepository.updateStatus(data.saleOrderId, next);
  return saleOrderRepository.findDetailedById(data.saleOrderId);
};

export const deleteSaleOrderService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const order = await saleOrderRepository.findById(data.saleOrderId, session);
      if (!order) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.saleOrderNotFound);
      }

      if (String(order.PostStatus || "").trim() !== "Accepted") {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.saleOrderCannotDeleteNotAccepted,
        );
      }

      const linkedDc = await saleOrderRepository.findActiveDcByOrderCode(
        order.OrderCode,
        session,
      );
      if (linkedDc) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.saleOrderCannotDeleteLinkedDc,
        );
      }

      await saleOrderRepository.deleteById(order._id, session);
      deletedId = order._id;
    });
    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const saleOrderCreditCheckService = async (data, user) => {
  const dist = await saleOrderRepository.findDistributorById(data.Distrbutor);
  if (!dist) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }
  await assertDistributorInUserCity(dist, user);

  const orderAmount = Number(data.TotalAmount) || 0;
  const orderDate = data.OrderDate || new Date();
  const checkCredit = dist.checkCredit === true;

  // Always resolve advance/ledger/available so UI can show even when checkCredit is off.
  const credit = await checkCreditLimit(dist, orderAmount, orderDate);
  const gate = await assertSaleOrderProcessCredit(dist, orderAmount, orderDate);
  // Aging amount is unpaid remaining, even when credit days/limit skip the pending shortcut.
  const agingAmount = await distributorAgingAmount(dist._id);

  return {
    checkCredit,
    City: dist.City || "",
    DistrbutorName: dist.DistrbutorName || "",
    DistrbutorSystemCode: dist.DistrbutorSystemCode || "",
    creditLimit: credit.creditLimit,
    creditDays: credit.creditDays,
    // Process gate = available/ledger room + overdue (+ checkCreditLimit if on)
    allowed: gate.allowed,
    reasons: gate.reasons || [],
    pending: credit.pending,
    daysUsed: credit.daysUsed,
    remainingLimit: credit.remainingLimit,
    agingRemaining: credit.agingRemaining,
    agingAmount,
    advance: credit.advance,
    ledger: credit.ledger,
    availableLimit: gate.availableLimit,
    ledgerRoom: gate.ledgerRoom,
    overdue: gate.overdue,
    orderAmount,
  };
};
