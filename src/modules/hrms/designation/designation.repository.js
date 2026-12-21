import { Designation } from "../../../model/designation.model.js";
import { findByName, findLastHrCode } from "../../../utils/hrCode.js";
import { notDeleted } from "../../../utils/notDeleted.js";

const EDITABLE = ["name", "description", "departmentId"];

const pickEditable = (data) =>
  Object.fromEntries(
    EDITABLE.filter((key) => data?.[key] !== undefined).map((key) => [
      key,
      data[key],
    ]),
  );

const DEPARTMENT_FIELDS = "name code";

export class DesignationRepository {
  async create(data) {
    return await Designation.create({ ...data, createdBy: data?.userId });
  }

  async findById(_id) {
    return await Designation.findOne({ _id, ...notDeleted }).populate(
      "departmentId",
      DEPARTMENT_FIELDS,
    );
  }

  async findLastCode() {
    return await findLastHrCode(Designation);
  }

  async findByName(name, excludeId) {
    return await findByName(Designation, name, excludeId);
  }

  async updateById(data) {
    return await Designation.findByIdAndUpdate(data?._id, pickEditable(data), {
      returnDocument: 'after',
      runValidators: true,
    });
  }

  async deleteById(data) {
    return await Designation.findByIdAndUpdate(
      data?._id,
      { softDelete: true },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Designation.find(notDeleted)
      .populate("departmentId", DEPARTMENT_FIELDS)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }

  async findNameIds() {
    return await Designation.find(notDeleted, {
      name: 1,
      code: 1,
      departmentId: 1,
    })
      .sort({ name: 1 })
      .lean();
  }

  async findByDepartment(departmentId) {
    return await Designation.find(
      { departmentId, ...notDeleted },
      { name: 1, code: 1, departmentId: 1 },
    )
      .sort({ name: 1 })
      .lean();
  }
}
