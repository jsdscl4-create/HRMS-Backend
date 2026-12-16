import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { getNextHrCode } from "../../../utils/hrCode.js";
import { DeductionTypeRepository } from "./deductionType.repository.js";

const deductionTypeRepository = new DeductionTypeRepository();

const assertNameFree = async (name, excludeId) => {
  if (name === undefined) return;
  const duplicate = await deductionTypeRepository.findByName(name, excludeId);
  if (duplicate)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      labels.deductionTypeAlreadyExists,
    );
};

export const createDeductionTypeService = async (data, userId) => {
  await assertNameFree(data.name);
  const code = getNextHrCode(await deductionTypeRepository.findLastCode());
  return await deductionTypeRepository.create({ ...data, code }, userId);
};

export const updateDeductionTypeService = async (data) => {
  const { deductionTypeId } = data;
  const record = await deductionTypeRepository.findById(deductionTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.deductionTypeNotFound);
  await assertNameFree(data.name, deductionTypeId);
  return await deductionTypeRepository.updateById({
    ...data,
    _id: deductionTypeId,
  });
};

export const deleteDeductionTypeService = async (data) => {
  const { deductionTypeId } = data;
  const record = await deductionTypeRepository.findById(deductionTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.deductionTypeNotFound);
  return await deductionTypeRepository.deleteById({ _id: deductionTypeId });
};

export const deductionTypeListService = async () =>
  await deductionTypeRepository.findAll();

export const deductionTypeNameIdService = async () =>
  await deductionTypeRepository.findActiveNameIds();

export const deductionTypeByIdService = async (id) => {
  const record = await deductionTypeRepository.findById(id);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.deductionTypeNotFound);
  return record;
};
