import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { getNextHrCode } from "../../../utils/hrCode.js";
import { AllowanceTypeRepository } from "./allowanceType.repository.js";

const allowanceTypeRepository = new AllowanceTypeRepository();

const assertNameFree = async (name, excludeId) => {
  if (name === undefined) return;
  const duplicate = await allowanceTypeRepository.findByName(name, excludeId);
  if (duplicate)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      labels.allowanceTypeAlreadyExists,
    );
};

export const createAllowanceTypeService = async (data, userId) => {
  await assertNameFree(data.name);
  const code = getNextHrCode(await allowanceTypeRepository.findLastCode());
  return await allowanceTypeRepository.createAllowanceType(
    { ...data, code },
    userId,
  );
};

export const updateAllowanceTypeService = async (data) => {
  const { allowanceTypeId } = data;
  const record = await allowanceTypeRepository.findById(allowanceTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.allowanceTypeNotFound);
  await assertNameFree(data.name, allowanceTypeId);
  return await allowanceTypeRepository.updateById({
    ...data,
    _id: allowanceTypeId,
  });
};

export const deleteAllowanceTypeService = async (data) => {
  const { allowanceTypeId } = data;
  const record = await allowanceTypeRepository.findById(allowanceTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.allowanceTypeNotFound);
  return await allowanceTypeRepository.deleteById({ _id: allowanceTypeId });
};

export const allowanceTypeListService = async () =>
  await allowanceTypeRepository.findAll();

export const allowanceTypeNameIdService = async () =>
  await allowanceTypeRepository.findActiveNameIds();

export const allowanceTypeByIdService = async (id) => {
  const record = await allowanceTypeRepository.findById(id);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.allowanceTypeNotFound);
  return record;
};
