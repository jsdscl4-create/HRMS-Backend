import { Designation } from "../../../model/designation.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";

export class DesignationRepository {
  async create(data, userId) {
    return await Designation.create({ ...data, createdBy: userId });
  }

  async findById(_id) {
    return await Designation.findById(_id);
  }

  async updateById(data) {
    return await Designation.findByIdAndUpdate(data?._id, {
      ...data,
      createdBy: data?.userId,
    });
  }

  async deleteById(data) {
    return await Designation.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async findAll() {
    return await Designation.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
