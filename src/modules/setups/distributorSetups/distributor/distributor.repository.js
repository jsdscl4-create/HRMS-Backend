import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { looseSearchPattern } from "../../../../utils/searchRegex.js";
import { Distributor } from "./distributor.model.js";

export class DistributorRepository {
  async create(data, userId) {
    return await Distributor.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await Distributor.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await Distributor.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await Distributor.find(
      { DistrbutorName: mongoose.trusted({ $in: names }) },
      { DistrbutorName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await Distributor.findOne({}, { DistrbutorSystemCode: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.DistrbutorSystemCode;
  }

  async updateById(_id, data, userId) {
    return await Distributor.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await Distributor.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Distributor.find(notDeleted)
      .populate("OrderBooker", "code OrderBookerName")
      .populate("Transporter", "code TransporterName")
      .populate("Store", "code StoreName")
      .populate("advanceDiscountPolicy", "value label Status")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }

  /**
   * Lean fields for pickers (Knockoff, etc.).
   * Optional search + limit for typeahead; omit limit for the full list.
   */
  async findOptions({ search, limit } = {}) {
    // Pickers show names — skip legacy rows with blank DistrbutorName (they sort first).
    const filter = {
      ...notDeleted,
      DistrbutorName: mongoose.trusted({ $regex: "\\S" }),
    };
    const text = String(search || "").trim();
    if (text) {
      // sanitizeFilter is on — $regex must be trusted or it is stripped.
      const escaped = looseSearchPattern(text);
      const regex = () =>
        mongoose.trusted({
          $regex: escaped,
          $options: "i",
        });
      filter.$or = [
        { DistrbutorName: regex() },
        { DistrbutorSystemCode: regex() },
      ];
    }

    let query = Distributor.find(filter)
      .select("DistrbutorName DistrbutorSystemCode City Store")
      .populate("Store", "code StoreName")
      .sort({ DistrbutorName: 1 });

    if (limit != null && limit !== "") {
      const safeLimit = Math.min(500, Math.max(1, Number(limit) || 300));
      query = query.limit(safeLimit);
    }

    return query.lean();
  }
}
