import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { getNextHrCode } from "../../../utils/hrCode.js";
import { DepartmentRepository } from "./department.repository.js";

const departmentRepository = new DepartmentRepository();

const assertNameFree = async (name, excludeId) => {
  if (name === undefined) return;
  const duplicate = await departmentRepository.findByName(name, excludeId);
  if (duplicate)
    throw new AppError(HTTP_STATUS.CONFLICT, labels.departmentAlreadyExists);
};

export const createDepartmentService = async (data, userId) => {
  await assertNameFree(data.name);
  const code = getNextHrCode(await departmentRepository.findLastCode());
  return await departmentRepository.create({ ...data, code, userId });
};

export const updateDepartmentService = async (data) => {
  const { departmentId } = data;
  const record = await departmentRepository.findById(departmentId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.departmentNotFound);
  await assertNameFree(data.name, departmentId);
  return await departmentRepository.updateById({
    ...data,
    _id: departmentId,
  });
};

export const deleteDepartmentService = async (data) => {
  const { departmentId } = data;
  const record = await departmentRepository.findById(departmentId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.departmentNotFound);
  return await departmentRepository.deleteById({ _id: departmentId });
};

export const departmentListService = async () =>
  await departmentRepository.findAll();

export const departmentNameIdService = async () =>
  await departmentRepository.findNameIds();

export const departmentByIdService = async (id) => {
  const record = await departmentRepository.findById(id);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.departmentNotFound);
  return record;
};
