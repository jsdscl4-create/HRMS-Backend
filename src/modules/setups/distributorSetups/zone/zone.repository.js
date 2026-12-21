import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { Zone } from "./zone.model.js";

export class ZoneRepository {
  async create(data, userId) {
    return await Zone.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await Zone.insertMany(docs.map((d) => ({ ...d, createdBy: userId })));
  }

  async findById(_id) {
    return await Zone.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await Zone.find(
      { ZoneName: mongoose.trusted({ $in: names }) },
      { ZoneName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await Zone.findOne({}, { code: 1 }).sort({ _id: -1 }).lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await Zone.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await Zone.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Zone.find(notDeleted)
      .populate("Region", "code RegionName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
