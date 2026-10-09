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
  // db.js me sanitizeFilter on hai jo $in ko $eq me wrap kar deta hai.
  // trusted() sirf us value par chalta hai jis par lagao ({ $in } par), poore filter par nahi
  async findExisting({ VendorName = [], ShortCode = [], salesFlowRef = [] }) {
    return await Vendor.find(
      {
        $or: [
          { VendorName: mongoose.trusted({ $in: VendorName }) },
          { ShortCode: mongoose.trusted({ $in: ShortCode }) },
          { salesFlowRef: mongoose.trusted({ $in: salesFlowRef }) },
        ],
      },
      { VendorName: 1, ShortCode: 1, salesFlowRef: 1 },
    ).lean();
  }

  // vendor ids ki list se vendors (code ke saath), delete hue vendors nahi
  async findByIds(ids) {
    return await Vendor.find(
      { _id: mongoose.trusted({ $in: ids }), softDelete: false },
      { code: 1, VendorName: 1 },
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
