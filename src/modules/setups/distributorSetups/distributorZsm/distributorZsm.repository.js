import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { DistributorZsm } from "./distributorZsm.model.js";

export class DistributorZsmRepository {
  async create(data, userId) {
    return await DistributorZsm.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await DistributorZsm.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await DistributorZsm.findOne({ _id, ...notDeleted });
  }

  // jo IDs pehle se maujood hain (deleted bhi, kyun ke ID unique hai)
  async findByIds(ids) {
    return await DistributorZsm.find(
      { ZsmID: mongoose.trusted({ $in: ids }) },
      { ZsmID: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await DistributorZsm.findOne({}, { code: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await DistributorZsm.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await DistributorZsm.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await DistributorZsm.find(notDeleted)
      .populate("Zone", "code ZoneName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
