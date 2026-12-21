import { DeductionType } from "../../../model/deductionType.model.js";
import { findByName, findLastHrCode } from "../../../utils/hrCode.js";
import { notDeleted } from "../../../utils/notDeleted.js";

const EDITABLE = [
  "name",
  "defaultAmount",
  "type",
  "description",
  "mandatory",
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

export class DeductionTypeRepository {
  async create(data, userId) {
    return await DeductionType.create({ ...data, createdBy: userId });
  }

  async findById(_id) {
    return await DeductionType.findOne({ _id, ...notDeleted });
  }

  async findLastCode() {
    return await findLastHrCode(DeductionType);
  }

  async findByName(name, excludeId) {
    return await findByName(DeductionType, name, excludeId);
  }

  async updateById(data) {
    return await DeductionType.findByIdAndUpdate(
      data?._id,
      pickEditable(data),
      { returnDocument: 'after', runValidators: true },
    );
  }

  async deleteById(data) {
    return await DeductionType.findByIdAndUpdate(
      data?._id,
      { softDelete: true },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await DeductionType.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }

  // payroll lookup: active only
  async findActiveNameIds() {
    return await DeductionType.find(
      { ...notDeleted, active: true },
      { name: 1, code: 1, defaultAmount: 1, type: 1 },
    )
      .sort({ name: 1 })
      .lean();
  }
}
