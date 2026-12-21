import { AllowanceType } from "../../../model/allowanceType.model.js";
import { findByName, findLastHrCode } from "../../../utils/hrCode.js";
import { notDeleted } from "../../../utils/notDeleted.js";

const EDITABLE = [
  "name",
  "defaultAmount",
  "type",
  "description",
  "taxApplicable",
  "active",
];

const pickEditable = (data) =>
  Object.fromEntries(
    EDITABLE.filter((key) => data?.[key] !== undefined).map((key) => [
      key,
      data[key],
    ]),
  );

export class AllowanceTypeRepository {
  async createAllowanceType(data, userId) {
    return await AllowanceType.create({ ...data, createdBy: userId });
  }

  async findById(_id) {
    return await AllowanceType.findOne({ _id, ...notDeleted });
  }

  async findLastCode() {
    return await findLastHrCode(AllowanceType);
  }

  async findByName(name, excludeId) {
    return await findByName(AllowanceType, name, excludeId);
  }

  async updateById(data) {
    return await AllowanceType.findByIdAndUpdate(
      data?._id,
      pickEditable(data),
      { returnDocument: 'after', runValidators: true },
    );
  }

  async deleteById(data) {
    return await AllowanceType.findByIdAndUpdate(
      data?._id,
      { softDelete: true },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await AllowanceType.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }

  // payroll lookup: active only
  async findActiveNameIds() {
    return await AllowanceType.find(
      { ...notDeleted, active: true },
      { name: 1, code: 1, defaultAmount: 1, type: 1 },
    )
      .sort({ name: 1 })
      .lean();
  }
}
