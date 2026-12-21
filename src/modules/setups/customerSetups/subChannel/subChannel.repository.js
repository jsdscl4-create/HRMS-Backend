import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { SubChannel } from "./subChannel.model.js";

export class SubChannelRepository {
  async create(data, userId) {
    return await SubChannel.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await SubChannel.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await SubChannel.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await SubChannel.find(
      { SubChanneName: mongoose.trusted({ $in: names }) },
      { SubChanneName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await SubChannel.findOne({}, { code: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await SubChannel.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await SubChannel.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await SubChannel.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
