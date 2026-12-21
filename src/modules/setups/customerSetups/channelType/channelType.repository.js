import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { ChannelType } from "./channelType.model.js";

export class ChannelTypeRepository {
  async create(data, userId) {
    return await ChannelType.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await ChannelType.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await ChannelType.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await ChannelType.find(
      { ChanneTypeName: mongoose.trusted({ $in: names }) },
      { ChanneTypeName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await ChannelType.findOne({}, { code: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await ChannelType.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await ChannelType.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await ChannelType.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
