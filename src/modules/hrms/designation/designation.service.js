import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { getNextHrCode } from "../../../utils/hrCode.js";
import { DepartmentRepository } from "../department/department.repository.js";
import { DesignationRepository } from "./designation.repository.js";

const designationRepository = new DesignationRepository();
const departmentRepository = new DepartmentRepository();

const assertNameFree = async (name, excludeId) => {
  if (name === undefined) return;
  const duplicate = await designationRepository.findByName(name, excludeId);
  if (duplicate)
    throw new AppError(HTTP_STATUS.CONFLICT, labels.designationAlreadyExists);
};

const assertDepartmentExists = async (departmentId) => {
  if (!departmentId) return;
  const department = await departmentRepository.findById(departmentId);
  if (!department)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.departmentNotFound);
};

export const createDesignationService = async (data, userId) => {
  await assertNameFree(data.name);
  await assertDepartmentExists(data.departmentId);
  const code = getNextHrCode(await designationRepository.findLastCode());
  return await designationRepository.create({ ...data, code, userId });
};

export const updateDesignationService = async (data) => {
  const { designationId } = data;
  const record = await designationRepository.findById(designationId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.designationNotFound);
  await assertNameFree(data.name, designationId);
  await assertDepartmentExists(data.departmentId);
  return await designationRepository.updateById({
    ...data,
    _id: designationId,
  });
};

export const deleteDesignationService = async (data) => {
  const { designationId } = data;
  const record = await designationRepository.findById(designationId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.designationNotFound);
  return await designationRepository.deleteById({ _id: designationId });
};

export const designationListService = async () =>
  await designationRepository.findAll();

export const designationNameIdService = async () =>
  await designationRepository.findNameIds();

export const designationByDepartmentService = async (departmentId) =>
  await designationRepository.findByDepartment(departmentId);

export const designationByIdService = async (id) => {
  const record = await designationRepository.findById(id);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.designationNotFound);
  return record;
};
