import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import UserModel from "../../../../model/user.model.js";
import { getNextStoreCode } from "../../../../utils/storeCode.js";
import {
  coerceStoreLocationField,
  normalizeStoreLocationInput,
} from "../../../../utils/storeLocations.js";
import { StoreRepository } from "./store.repository.js";

const storeRepository = new StoreRepository();

const withNormalizedLocation = (data) => {
  if (!data || data.Location === undefined) return data;
  return {
    ...data,
    Location: normalizeStoreLocationInput(data.Location),
  };
};

export const createStoreService = async (data, userId) => {
  // store model se aakhri code uthao, us se agla banao (STR-001, STR-002 ...)
  const lastCode = await storeRepository.findLastCode();
  const code = getNextStoreCode(lastCode);
  const payload = withNormalizedLocation(data);
  if (!payload.Location?.length) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "At least one Location is required");
  }
  const newStore = await storeRepository.create({
    ...payload,
    code,
    userId,
  });
  return newStore;
};

export const updateStoreService = async (data, userId) => {
  const { storeId, ...fields } = withNormalizedLocation(data);
  if (fields.Location !== undefined && !fields.Location.length) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "At least one Location is required");
  }
  const record = await storeRepository.findById(storeId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.storeNotFound);
  const updatedStore = await storeRepository.updateById({
    ...fields,
    _id: storeId,
    userId,
  });
  return updatedStore;
};

export const deleteStoreService = async (data, userId) => {
  const { storeId } = data;
  const record = await storeRepository.findById(storeId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.storeNotFound);
  const deletedStore = await storeRepository.deleteById({
    _id: storeId,
    userId,
  });
  await UserModel.updateMany({ Store: storeId }, { $pull: { Store: storeId } });
  return deletedStore;
};

export const storeListService = async () => {
  const records = await storeRepository.findAll();
  // Dual-read: legacy scalar Location → array in response only (DB untouched until migration)
  return Array.isArray(records)
    ? records.map((row) => coerceStoreLocationField(row))
    : records;
};
