import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { ReligionRepository } from "./religion.repository.js";

const religionRepository = new ReligionRepository();

export const createReligionService = async (data, userId) => {
  const newReligion = await religionRepository.create({
    ...data,
    userId,
  });
  return newReligion;
};

export const updateReligionService = async (data, userId) => {
  const { religionId } = data;
  const record = await religionRepository.findById(religionId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.religionNotFound);
  const updatedReligion = await religionRepository.updateById({
    ...data,
    _id: religionId,
    userId,
  });
  return updatedReligion;
};

export const deleteReligionService = async (data, userId) => {
  const { religionId } = data;
  const record = await religionRepository.findById(religionId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.religionNotFound);
  const deletedReligion = await religionRepository.deleteById({
    _id: religionId,
    userId,
  });
  return deletedReligion;
};

export const religionListService = async () => {
  const records = await religionRepository.findAll();
  return records;
};
