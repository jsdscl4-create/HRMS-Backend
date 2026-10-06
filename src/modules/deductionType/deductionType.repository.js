import { DeductionType } from "../../model/deductionType.model";

export class DeductionTypeRepository {
  async createDeductionType(data, userId) {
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
    return await DeductionType.find({ softDelete: false })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
