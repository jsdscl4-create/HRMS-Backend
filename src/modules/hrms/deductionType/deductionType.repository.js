import { DeductionType } from "../../../model/deductionType.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";

export class DeductionTypeRepository {
  async create(data, userId) {
    return await DeductionType.create({ ...data, createdBy: userId });
  }

  async findById(_id) {
    return await DeductionType.findById(_id);
  }

  async updateById(data) {
    return await DeductionType.findByIdAndUpdate(
      data?._id,
      {
        ...data,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async deleteById(data) {
    return await DeductionType.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async findAll() {
    return await DeductionType.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
