import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { Region } from "./region.model.js";

export class RegionRepository {
  async create(data, userId) {
    return await Region.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await Region.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await Region.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await Region.find(
      { RegionName: mongoose.trusted({ $in: names }) },
      { RegionName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await Region.findOne({}, { code: 1 }).sort({ _id: -1 }).lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await Region.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { new: true },
    );
  }

  async deleteById(_id, userId) {
    return await Region.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { new: true },
    );
  }

  async findAll() {
    return await Region.find(notDeleted)
      .populate("Group", "code GroupName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
