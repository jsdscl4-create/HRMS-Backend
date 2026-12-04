import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import {
  duplicateProductIds,
  nextTargetCode,
  periodFromMonth,
  text,
} from "./orderBookerTarget.helpers.js";
import { orderBookerTargetRepository as repo } from "./orderBookerTarget.repository.js";

const requireFields = (Month, OrderBooker, TargetData) => {
  if (!Month) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.orderBookerTargetMonthRequired,
    );
  }
  if (!OrderBooker) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.orderBookerTargetBookerRequired,
    );
  }
  if (!Array.isArray(TargetData) || !TargetData.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.orderBookerTargetDataRequired,
    );
  }
  const dupes = duplicateProductIds(TargetData);
  if (dupes.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.orderBookerTargetDuplicateProduct,
    );
  }
};

export const createOrderBookerTargetService = async (body, userId) => {
  const Month = text(body.Month);
  const OrderBooker = text(body.OrderBooker);
  const Remarks = text(body.Remarks);
  const TargetData = Array.isArray(body.TargetData) ? body.TargetData : [];

  requireFields(Month, OrderBooker, TargetData);

  const existing = await repo.findByBookerAndMonth(OrderBooker, Month);
  if (existing.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.orderBookerTargetAlreadyUpload,
    );
  }

  const Code = nextTargetCode(await repo.findLastCode());
  return repo.create({
    Code,
    Month,
    Remarks,
    OrderBooker,
    TargetData,
    createdBy: userId || undefined,
  });
};

export const orderBookerTargetListService = async () => repo.findAll();

export const orderBookerTargetDetailService = async (id) => {
  const data = await repo.findByIdLean(id);
  if (!data) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.orderBookerTargetNotFound,
    );
  }
  return data;
};

export const updateOrderBookerTargetService = async (id, body, userId) => {
  const existing = await repo.findById(id);
  if (!existing) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.orderBookerTargetNotFound,
    );
  }

  const Month = body.Month != null ? text(body.Month) : existing.Month;
  const OrderBooker =
    body.OrderBooker != null ? text(body.OrderBooker) : existing.OrderBooker;
  const Remarks =
    body.Remarks != null ? text(body.Remarks) : existing.Remarks;
  const TargetData =
    body.TargetData != null ? body.TargetData : existing.TargetData;

  requireFields(Month, OrderBooker, TargetData);

  const clashes = await repo.findByBookerAndMonth(OrderBooker, Month, id);
  if (clashes.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.orderBookerTargetAlreadyUpload,
    );
  }

  return repo.updateById(id, {
    Month,
    OrderBooker,
    Remarks,
    TargetData,
    updatedBy: userId || undefined,
  });
};

export const deleteOrderBookerTargetService = async (id) => {
  const existing = await repo.findById(id);
  if (!existing) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.orderBookerTargetNotFound,
    );
  }
  await repo.deleteById(id);
  return { id };
};

export const getTargetByMonthService = async (month) => {
  const Month = text(month);
  if (!Month || !/^\d{4}-\d{2}$/.test(Month)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.orderBookerTargetMonthRequired,
    );
  }
  const { startDate, endDate } = periodFromMonth(Month);
  const [data, DCData, Order] = await Promise.all([
    repo.findByMonth(Month),
    repo.findDcLines(startDate, endDate),
    repo.findOrderLines(startDate, endDate),
  ]);
  return { data, DCData, Order };
};
