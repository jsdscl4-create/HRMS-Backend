import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { Territory } from "./territory.model.js";

export class TerritoryRepository {
  async create(data, userId) {
    return await Territory.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await Territory.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await Territory.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await Territory.find(
      { TerrotoryName: mongoose.trusted({ $in: names }) },
      { TerrotoryName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await Territory.findOne({}, { code: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await Territory.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await Territory.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Territory.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
