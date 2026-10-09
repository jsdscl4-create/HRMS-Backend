import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { OrderBookerRepository } from "./orderBooker.repository.js";

const orderBookerRepository = new OrderBookerRepository();

export const createOrderBookerService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await orderBookerRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await orderBookerRepository.create({ ...data, code }, userId);
};

export const bulkCreateOrderBookerService = async (data, userId) => {
  const lastCode = await orderBookerRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await orderBookerRepository.createMany(docs, userId);
};

export const updateOrderBookerService = async (data, userId) => {
  const { orderBookerId, ...fields } = data;
  const record = await orderBookerRepository.findById(orderBookerId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.orderBookerNotFound);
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
