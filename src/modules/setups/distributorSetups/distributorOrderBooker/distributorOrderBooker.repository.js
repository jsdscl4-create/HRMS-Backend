import mongoose from "mongoose";
import { DistributorOrderBooker } from "./distributorOrderBooker.model.js";

export class DistributorOrderBookerRepository {
  async create(data, userId) {
    return await DistributorOrderBooker.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await DistributorOrderBooker.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await DistributorOrderBooker.findOne({ _id, softDelete: false });
  }

  // jo IDs pehle se maujood hain (deleted bhi, kyun ke ID unique hai)
  async findByIds(ids) {
    return await DistributorOrderBooker.find(
      { OrderBookerID: mongoose.trusted({ $in: ids }) },
      { OrderBookerID: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await DistributorOrderBooker.findOne({}, { code: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await DistributorOrderBooker.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { new: true },
    );
  }

  async deleteById(_id, userId) {
    return await DistributorOrderBooker.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { new: true },
    );
  }

  async findAll() {
    return await DistributorOrderBooker.find({ softDelete: false })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
