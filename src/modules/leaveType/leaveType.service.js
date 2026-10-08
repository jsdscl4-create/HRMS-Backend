import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { AppError } from "../../errors/AppError.js";
import { labels } from "../../labels/index.js";
import { LeaveTypeRepository } from "./leaveType.repository.js";

const leaveTypeRepository = new LeaveTypeRepository();

export const createLeaveTypeService = async (data, userId) => {
  const newLeaveType = await leaveTypeRepository.create({
    ...data,
    userId,
  });
  return newLeaveType;
};

export const updateLeaveTypeService = async (data, userId) => {
  const { leaveTypeId } = data;
  const record = await leaveTypeRepository.findById(leaveTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.leaveTypeNotFound);
  const updatedLeaveType = await designationRepository.updateById({
    ...data,
    _id: designationId,
    userId,
  });
  return updatedDesignation;
};

export const deleteLeaveTypeService = async (data, userId) => {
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
