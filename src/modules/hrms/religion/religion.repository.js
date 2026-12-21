import { Religion } from "../../../model/religion.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";

export class ReligionRepository {
  async create(data) {
    return await Religion.create({ ...data, createdBy: data?.userId });
  }

  async findById(_id) {
    return await Religion.findById(_id);
  }

  async updateById(data) {
    return await Religion.findByIdAndUpdate(data?._id, {
      ...data,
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
      { returnDocument: 'after' },
    );
  }
  async findAll() {
    return await Religion.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
