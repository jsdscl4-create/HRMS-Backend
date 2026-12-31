import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { LeaveTypeRepository } from "./leaveType.repository.js";

const leaveTypeRepository = new LeaveTypeRepository();

export const createLeaveTypeService = async (data, userId) => {
  const newLeaveType = await leaveTypeRepository.create(data, userId);
  return newLeaveType;
};

export const updateLeaveTypeService = async (data, userId) => {
  const { leaveTypeId } = data;
  const record = await leaveTypeRepository.findById(leaveTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.leaveTypeNotFound);
  const updatedLeaveType = await leaveTypeRepository.updateById({
    ...data,
    _id: leaveTypeId,
    userId,
  });
  return updatedLeaveType;
};

export const deleteLeaveTypeService = async (data, userId) => {
  const { leaveTypeId } = data;
  const record = await leaveTypeRepository.findById(leaveTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.leaveTypeNotFound);
  const deletedLeaveType = await leaveTypeRepository.deleteById({
    _id: leaveTypeId,
    userId,
  });
  return deletedLeaveType;
};

export const leaveTypeListService = async () => {
  const records = await leaveTypeRepository.findAll();
  return records;
};
