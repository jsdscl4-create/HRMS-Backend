import { Department } from "../../../model/department.model.js";
import { findByName, findLastHrCode } from "../../../utils/hrCode.js";
import { notDeleted } from "../../../utils/notDeleted.js";

const EDITABLE = ["name", "description", "status"];

const pickEditable = (data) =>
  Object.fromEntries(
    EDITABLE.filter((key) => data?.[key] !== undefined).map((key) => [
      key,
      data[key],
    ]),
  );

export class DepartmentRepository {
  async create(data) {
    return await Department.create({ ...data, createdBy: data?.userId });
  }

  async findById(_id) {
    return await Department.findOne({ _id, ...notDeleted });
  }

  async findLastCode() {
    return await findLastHrCode(Department);
  }

  async findByName(name, excludeId) {
    return await findByName(Department, name, excludeId);
  }

  async updateById(data) {
    return await Department.findByIdAndUpdate(data?._id, pickEditable(data), {
      returnDocument: 'after',
      runValidators: true,
    });
  }

  async deleteById(data) {
    return await Department.findByIdAndUpdate(
      data?._id,
      { softDelete: true },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Department.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }

  async findNameIds() {
    return await Department.find(notDeleted, { name: 1, code: 1, status: 1 })
      .sort({ name: 1 })
      .lean();
  }
}
