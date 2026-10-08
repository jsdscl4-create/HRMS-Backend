import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { EarningDeductionCodeRepository } from "./earningDeductionCode.repository.js";

const earningDeductionCodeRepository = new EarningDeductionCodeRepository();

export const createEarningDeductionCodeService = async (data, userId) => {
  const newEarningDeductionCode = await earningDeductionCodeRepository.create(
    data,
    userId,
  );
  return newEarningDeductionCode;
};

export const updateEarningDeductionCodeService = async (data, userId) => {
  const { earningDeductionCodeId } = data;
  const record = await earningDeductionCodeRepository.findById(
    earningDeductionCodeId,
  );
  if (!record)
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.earningDeductionCodeNotFound,
    );

  const updatedEarningDeductionCode =
    await earningDeductionCodeRepository.updateById({
      ...data,
      _id: earningDeductionCodeId,
      userId,
    });

  return updatedEarningDeductionCode;
};

export const deleteEarningDeductionCodeService = async (data, userId) => {
  const { earningDeductionCodeId } = data;
  const record = await earningDeductionCodeRepository.findById(
    earningDeductionCodeId,
  );
  if (!record)
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.earningDeductionCodeNotFound,
    );

  const deletedEarningDeductionCode =
    await earningDeductionCodeRepository.deleteById({
      _id: earningDeductionCodeId,
      userId,
    });

  return deletedEarningDeductionCode;
};

export const earningDeductionCodeListService = async () => {
  const records = await earningDeductionCodeRepository.findAll();
  return records;
};
