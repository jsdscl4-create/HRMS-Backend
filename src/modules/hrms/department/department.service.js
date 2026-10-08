import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { DepartmentRepository } from "./department.repository.js";

const departmentRepository = new DepartmentRepository();

export const createDepartmentService = async (data, userId) => {
  const newDepartment = await departmentRepository.create({
    ...data,
    userId,
  });
  return newDepartment;
};

export const updateDepartmentService = async (data, userId) => {
  const { departmentId } = data;
  const record = await departmentRepository.findById(departmentId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.departmentNotFound);
  const updatedDepartment = await departmentRepository.updateById({
    ...data,
    _id: departmentId,
    userId,
  });
  return updatedDepartment;
};

export const deleteDepartmentService = async (data, userId) => {
  const { departmentId } = data;
  const record = await departmentRepository.findById(departmentId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.departmentNotFound);
  const deletedDepartment = await departmentRepository.deleteById({
    _id: departmentId,
    userId,
  });
  return deletedDepartment;
};

export const departmentListService = async () => {
  const records = await departmentRepository.findAll();
  return records;
};
