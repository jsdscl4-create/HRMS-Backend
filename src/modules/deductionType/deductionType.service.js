import { HTTP_STATUS } from "../../constants/httpStatus";
import { AppError } from "../../errors/AppError";
import { labels } from "../../labels";
import { DeductionTypeRepository } from "./deductionType.repository";

const deductionTypeRepository = new DeductionTypeRepository();

export const createDeductionTypeService = async (data, userId) => {
  const addDeductionType = await deductionTypeRepository.createDeductionType(
    data,
    userId,
  );
  return addDeductionType;
};

export const updateDeductionTypeService = async (data, userId) => {
  const { deductionTypeId } = data;
  const record = await deductionTypeRepository.findById(deductionTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.deductionTypeNotFound);
};
