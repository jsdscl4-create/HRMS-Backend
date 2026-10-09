import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { buildMasterCode } from "../../../../utils/masterCode.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { OrderBookerRepository } from "./orderBooker.repository.js";

const orderBookerRepository = new OrderBookerRepository();

const getVendorOrThrow = async (vendorId) => {
  const vendor = await orderBookerRepository.findVendorById(vendorId);
  if (!vendor) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);
  return vendor;
};

export const createOrderBookerService = async (data, userId) => {
  const vendor = await getVendorOrThrow(data.Vendor);
  const lastCode = await orderBookerRepository.findLastCode();
  const code = getNextCode(lastCode);
  const masterCode = buildMasterCode(vendor.code, code);
  return await orderBookerRepository.create(
    { ...data, code, masterCode },
    userId,
  );
};

export const bulkCreateOrderBookerService = async (data, userId) => {
  const vendorIds = [...new Set(data.entries.map((e) => e.Vendor))];
  const vendors = await orderBookerRepository.findVendorsByIds(vendorIds);
  const vendorCodes = new Map(vendors.map((v) => [String(v._id), v.code]));
  if (vendorCodes.size !== vendorIds.length)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);

  const lastCode = await orderBookerRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode).map((d) => ({
    ...d,
    masterCode: buildMasterCode(vendorCodes.get(d.Vendor), d.code),
  }));
  return await orderBookerRepository.createMany(docs, userId);
};

export const updateOrderBookerService = async (data, userId) => {
  const { orderBookerId, ...fields } = data;
  const record = await orderBookerRepository.findById(orderBookerId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.orderBookerNotFound);
  if (fields.Vendor) {
    const vendor = await getVendorOrThrow(fields.Vendor);
    fields.masterCode = buildMasterCode(vendor.code, record.code);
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
