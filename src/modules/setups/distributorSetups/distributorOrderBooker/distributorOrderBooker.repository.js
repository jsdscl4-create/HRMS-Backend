import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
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
    return await DistributorOrderBooker.findOne({ _id, ...notDeleted });
  }

  // jo IDs pehle se maujood hain (deleted bhi, kyun ke ID unique hai)
  async findByIds(ids) {
    return await DistributorOrderBooker.find(
      { OrderBookerID: mongoose.trusted({ $in: ids }) },
      { OrderBookerID: 1 },
    ).lean();
  }

  /** Active order booker with same name (case-insensitive). */
  async findByName(name, excludeId) {
    const trimmed = String(name ?? "").trim();
    if (!trimmed) return null;
    const filter = {
      ...notDeleted,
      OrderBookerName: new RegExp(
        `^${trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        "i",
      ),
    };
    if (excludeId) filter._id = { $ne: excludeId };
    return await DistributorOrderBooker.findOne(filter, {
      OrderBookerName: 1,
    }).lean();
  }

  async findByNames(names) {
    const list = [
      ...new Set(
        (names || []).map((n) => String(n ?? "").trim()).filter(Boolean),
      ),
    ];
    if (!list.length) return [];
    const or = list.map(
      (name) => ({
        OrderBookerName: new RegExp(
          `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
          "i",
        ),
      }),
    );
    return await DistributorOrderBooker.find(
      { ...notDeleted, $or: or },
      { OrderBookerName: 1 },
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
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await DistributorOrderBooker.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await DistributorOrderBooker.find(notDeleted)
      .populate("Zsm", "code ZsmName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
