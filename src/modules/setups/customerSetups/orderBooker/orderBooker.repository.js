import mongoose from "mongoose";
import { Vendor } from "../../productSetup/vendor/vendor.model.js";
import { OrderBooker } from "./orderBooker.model.js";

export class OrderBookerRepository {
  // masterCode banane ke liye vendor ka code chahiye
  async findVendorById(_id) {
    return await Vendor.findOne({ _id, softDelete: false }, { code: 1 }).lean();
  }

  // db.js me sanitizeFilter on hai, is liye $in ke liye trusted() zaroori hai
  async findVendorsByIds(ids) {
    return await Vendor.find(
      { _id: mongoose.trusted({ $in: ids }), softDelete: false },
      { code: 1 },
    ).lean();
  }

  async create(data, userId) {
    return await OrderBooker.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await OrderBooker.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await OrderBooker.findOne({ _id, softDelete: false });
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await OrderBooker.findOne({}, { code: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await OrderBooker.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { new: true },
    );
  }

  async deleteById(_id, userId) {
    return await OrderBooker.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { new: true },
    );
  }

  async findAll() {
    return await OrderBooker.find({ softDelete: false })
      .populate("Vendor", "code VendorName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
