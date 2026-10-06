import { Designation } from "../../model/designation.model.js";

export class DesignationRepository {
  async saveDesignation(data) {
    return await Designation.create({ ...data, createdBy: data?.userId });
  }

  async findById(_id) {
    return await Designation.findById(_id);
  }

  async updateById(data) {
    return await Designation.findByIdAndUpdate(data?._id, {
      name: data?.name,
      description: data?.description,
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
    return await Designation.find({ softDelete: false })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
