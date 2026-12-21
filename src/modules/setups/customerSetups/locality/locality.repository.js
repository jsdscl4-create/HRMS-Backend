import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { Locality } from "./locality.model.js";

export class LocalityRepository {
  async create(data, userId) {
    return await Locality.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await Locality.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await Locality.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await Locality.find(
      { LocalityName: mongoose.trusted({ $in: names }) },
      { LocalityName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await Locality.findOne({}, { code: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await Locality.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await Locality.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Locality.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
