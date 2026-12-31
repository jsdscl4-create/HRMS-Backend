import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { generateOrderBookerCode } from "../../../../utils/orderBookerCode.js";
import { OrderBookerRepository } from "./orderBooker.repository.js";

const orderBookerRepository = new OrderBookerRepository();

export const createOrderBookerService = async (data, userId) => {
  const existing = await orderBookerRepository.findByVendorAndName(
    data.Vendor,
    data.OrderBookerName,
  );
  if (existing)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${data.OrderBookerName}`,
    );
  // VendorCode / OrderBookerCode / MasterCode server generate karta hai
  const codes = await generateOrderBookerCode(data.Vendor);
  const payload = { ...data, ...codes };
  return await orderBookerRepository.create(payload, userId);
};

export const bulkCreateOrderBookerService = async (data, userId) => {
  for (const entry of data.entries) {
    const existing = await orderBookerRepository.findByVendorAndName(
      entry.Vendor,
      entry.OrderBookerName,
    );
    if (existing)
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        `${labels.alreadyExists}: ${entry.OrderBookerName}`,
      );
  }
  const docs = [];
  for (const entry of data.entries) {
    const codes = await generateOrderBookerCode(entry.Vendor);
    docs.push({ ...entry, ...codes });
  }
  return await orderBookerRepository.createMany(docs, userId);
};

export const updateOrderBookerService = async (data, userId) => {
  const {
    orderBookerId,
    Vendor,
    VendorCode,
    OrderBookerCode,
    MasterCode,
    code,
    masterCode,
    ...fields
  } = data;
  const record = await orderBookerRepository.findById(orderBookerId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.orderBookerNotFound);
  if (fields.OrderBookerName) {
    const existing = await orderBookerRepository.findByVendorAndName(
      record.Vendor,
      fields.OrderBookerName,
      record._id,
    );
    if (existing)
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        `${labels.alreadyExists}: ${fields.OrderBookerName}`,
      );
  }
  return await orderBookerRepository.updateById(orderBookerId, fields, userId);
};

export const deleteOrderBookerService = async (data, userId) => {
  const { orderBookerId } = data;
  const record = await orderBookerRepository.findById(orderBookerId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.orderBookerNotFound);
  return await orderBookerRepository.deleteById(orderBookerId, userId);
};

export const orderBookerListService = async () => {
  return await orderBookerRepository.findAll();
};
