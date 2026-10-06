import { Religion } from "../../model/religion.model.js";

export class ReligionRepository {
  async createReligion(data) {
    return await Religion.create({ ...data, createdBy: data?.userId });
  }

  async findById(_id) {
    return await Religion.findById(_id);
  }

  async updateById(data) {
    return await Religion.findByIdAndUpdate(data?._id, {
      code: data?.code,
      name: data?.name,
      description: data?.description,
      createdBy: data?.userId,
    });
  }
  async deleteById(data) {
    return await Religion.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }
  async findAll() {
    return await Religion.find({ softDelete: false })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
