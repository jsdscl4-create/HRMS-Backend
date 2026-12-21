import { EarningDeductionCode } from "../../../model/earningDeductionCode.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";

export class EarningDeductionCodeRepository {
  async create(data, userId) {
    return await EarningDeductionCode.create({ ...data, createdBy: userId });
  }

  async findById(_id) {
    return await EarningDeductionCode.findById(_id);
  }

  async updateById(data) {
    return await EarningDeductionCode.findByIdAndUpdate(
      data?._id,
      {
        ...data,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async deleteById(data) {
    return await EarningDeductionCode.findByIdAndUpdate(
      data?._id,
      {
        createdBy: data?.userId,
        softDelete: true,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await EarningDeductionCode.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
