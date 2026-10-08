import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { AllowanceTypeRepository } from "./allowanceType.repository.js";

const allowanceTypeRepository = new AllowanceTypeRepository();

export const createAllowanceTypeService = async (data, userId) => {
  const newAllowanceType = await allowanceTypeRepository.createAllowanceType(
    data,
    userId,
  );
  return newAllowanceType;
};

export const updateAllowanceTypeService = async (data, userId) => {
  const { allowanceTypeId } = data;
  const record = await allowanceTypeRepository.findById(allowanceTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.allowanceTypeNotFound);
  const updatedAllowanceType = await allowanceTypeRepository.updateById({
    ...data,
    _id: allowanceTypeId,
    userId,
  });
  return updatedAllowanceType;
};

export const deleteAllowanceTypeService = async (data, userId) => {
  const { allowanceTypeId } = data;
  const record = await allowanceTypeRepository.findById(allowanceTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.allowanceTypeNotFound);
  const deletedAllowanceType = await allowanceTypeRepository.deleteById({
    _id: allowanceTypeId,
    userId,
  });
  return deletedAllowanceType;
};

export const allowanceTypeListService = async () => {
  const records = await allowanceTypeRepository.findAll();
  return records;
};
