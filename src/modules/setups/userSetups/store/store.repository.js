import { Store } from "./store.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";

export class StoreRepository {
  async create(data) {
    return await Store.create({ ...data, createdBy: data?.userId });
  }

  async findById(_id) {
    return await Store.findOne({ _id, ...notDeleted });
  }

  async findLastCode() {
    const last = await Store.findOne({}, { code: 1 })
      .sort({ createdAt: -1 })
      .lean();
    return last?.code;
  }

  async updateById(data) {
    // code kabhi update nahi hota
    const { _id, userId, code, ...fields } = data;
    return await Store.findByIdAndUpdate(
      _id,
      { ...fields, createdBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(data) {
    return await Store.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Store.find()
      .populate("Location", "code LocationName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
