import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { getNextStoreCode } from "../../../../utils/storeCode.js";
import { StoreRepository } from "./store.repository.js";

const storeRepository = new StoreRepository();

export const createStoreService = async (data, userId) => {
  // store model se aakhri code uthao, us se agla banao (STR-001, STR-002 ...)
  const lastCode = await storeRepository.findLastCode();
  const code = getNextStoreCode(lastCode);
  const newStore = await storeRepository.create({
    ...data,
    code,
    userId,
  });
  return newStore;
};

export const updateStoreService = async (data, userId) => {
  const { storeId, ...fields } = data;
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
  return deletedStore;
};

export const storeListService = async () => {
  const records = await storeRepository.findAll();
  return records;
};
