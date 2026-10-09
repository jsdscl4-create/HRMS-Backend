import mongoose from "mongoose";
import { Vendor } from "./vendor.model.js";

export class VendorRepository {
  async create(data) {
    const { userId, ...fields } = data;
    return await Vendor.create({ ...fields, createdBy: userId });
  }

  async insertMany(docs, session) {
    return await Vendor.insertMany(docs, { session, ordered: true });
  }

  async findById(_id) {
    return await Vendor.findOne({ _id, softDelete: false });
  }

  async findLastCode(session) {
    const last = await Vendor.findOne({}, { code: 1 })
      .sort({ createdAt: -1 })
      .session(session ?? null)
      .lean();
    return last?.code;
  }

  // soft deleted bhi check hote hain kyunke unique index un par bhi laga hai.
  // db.js me sanitizeFilter on hai jo $in ko $eq me wrap kar deta hai, is liye trusted() zaroori hai
  async findExisting({ VendorName = [], ShortCode = [], salesFlowRef = [] }) {
    return await Vendor.find(
      mongoose.trusted({
        $or: [
          { VendorName: { $in: VendorName } },
          { ShortCode: { $in: ShortCode } },
          { salesFlowRef: { $in: salesFlowRef } },
        ],
      }),
      { VendorName: 1, ShortCode: 1, salesFlowRef: 1 },
    ).lean();
  }

  async updateById(data) {
    // code kabhi update nahi hota
    const { _id, userId, code, ...fields } = data;
    return await Vendor.findByIdAndUpdate(
      _id,
      { ...fields, updatedBy: userId },
      { new: true, runValidators: true },
    );
  }

  async deleteById(data) {
    return await Vendor.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        updatedBy: data?.userId,
      },
      { new: true },
    );
  }

  async findAll() {
    return await Vendor.find({ softDelete: false })
      .populate("Store", "code StoreName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
