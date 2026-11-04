import { AllowanceType } from "../../../model/allowanceType.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";

export class AllowanceTypeRepository {
  async createAllowanceType(data, userId) {
    return await AllowanceType.create({ ...data, createdBy: userId });
  }

  async findById(_id) {
    return await AllowanceType.findById(_id);
  }

  async updateById(data) {
    return await AllowanceType.findByIdAndUpdate(
      data?._id,
      {
        ...data,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async deleteById(data) {
    return await AllowanceType.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async findAll() {
    return await AllowanceType.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
