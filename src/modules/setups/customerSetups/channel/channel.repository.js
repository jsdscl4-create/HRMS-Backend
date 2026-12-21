import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { Channel } from "./channel.model.js";

export class ChannelRepository {
  async create(data, userId) {
    return await Channel.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await Channel.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await Channel.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await Channel.find(
      { ChanneName: mongoose.trusted({ $in: names }) },
      { ChanneName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await Channel.findOne({}, { code: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await Channel.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await Channel.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Channel.find(notDeleted)
      .populate("ChanneType", "code ChanneTypeName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
