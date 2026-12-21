import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { Town } from "./town.model.js";

export class TownRepository {
  async create(data, userId) {
    return await Town.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await Town.insertMany(docs.map((d) => ({ ...d, createdBy: userId })));
  }

  async findById(_id) {
    return await Town.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await Town.find(
      { TownName: mongoose.trusted({ $in: names }) },
      { TownName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await Town.findOne({}, { code: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await Town.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await Town.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Town.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
