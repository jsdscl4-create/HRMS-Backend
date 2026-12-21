import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { City } from "./city.model.js";

export class CityRepository {
  async create(data, userId) {
    return await City.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await City.insertMany(docs.map((d) => ({ ...d, createdBy: userId })));
  }

  async findById(_id) {
    return await City.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await City.find(
      { CityName: mongoose.trusted({ $in: names }) },
      { CityName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await City.findOne({}, { code: 1 }).sort({ _id: -1 }).lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await City.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await City.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await City.find(notDeleted)
      .populate("Zone", "code ZoneName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
