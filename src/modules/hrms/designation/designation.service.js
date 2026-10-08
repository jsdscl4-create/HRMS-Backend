import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { DesignationRepository } from "./designation.repository.js";

const designationRepository = new DesignationRepository();

export const createDesignationService = async (data, userId) => {
  const newDesignation = await designationRepository.create({
    ...data,
    userId,
  });
  return newDesignation;
};

export const updateDesignationService = async (data, userId) => {
  const { designationId } = data;
  const record = await designationRepository.findById(designationId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.designationNotFound);
  const updatedDesignation = await designationRepository.updateById({
    ...data,
    _id: designationId,
    userId,
  });
  return updatedDesignation;
};

export const deleteDesignationService = async (data, userId) => {
  const { designationId } = data;
  const record = await designationRepository.findById(designationId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.designationNotFound);
  const deletedDesignation = await designationRepository.deleteById({
    _id: designationId,
    userId,
  });
  return deletedDesignation;
};

export const designationListService = async () => {
  const records = await designationRepository.findAll();
  return records;
};
