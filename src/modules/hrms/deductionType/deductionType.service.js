import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { DeductionTypeRepository } from "./deductionType.repository.js";

const deductionTypeRepository = new DeductionTypeRepository();

export const createDeductionTypeService = async (data, userId) => {
  const addDeductionType = await deductionTypeRepository.create(data, userId);
  return addDeductionType;
};

export const updateDeductionTypeService = async (data, userId) => {
  const { deductionTypeId } = data;
  const record = await deductionTypeRepository.findById(deductionTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.deductionTypeNotFound);
  const updatedDeductionType = await deductionTypeRepository.updateById({
    ...data,
    _id: deductionTypeId,
    userId,
  });
  return updatedDeductionType;
};

export const deleteDeductionTypeService = async (data, userId) => {
  const { deductionTypeId } = data;
  const record = await deductionTypeRepository.findById(deductionTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.deductionTypeNotFound);
  const deletedDeductionType = await deductionTypeRepository.deleteById({
    _id: deductionTypeId,
    userId,
  });
  return deletedDeductionType;
};

export const deductionTypeListService = async () => {
  const records = await deductionTypeRepository.findAll();
  return records;
};
