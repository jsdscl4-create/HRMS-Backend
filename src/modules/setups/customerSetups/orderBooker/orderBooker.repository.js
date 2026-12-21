import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { toObjectId } from "../../../../utils/objectId.js";
import { OrderBooker } from "./orderBooker.model.js";

export class OrderBookerRepository {
  async create(data, userId) {
    const doc = { ...data, createdBy: userId };
    try {
    } catch (_e) { }
    try {
      await OrderBooker.collection.dropIndex("code_1");

      // #endregion
    } catch (dropErr) {
      if (dropErr.code !== 27) throw dropErr;
    }
    try {
      await OrderBooker.collection.createIndex(
        { Vendor: 1, OrderBookerName: 1 },
        { unique: true, name: "Vendor_1_OrderBookerName_1" },
      );
    } catch (_idxErr) {
    }
    try {
      return await OrderBooker.create(doc);
    } catch (err) {
      throw err;
    }
  }

  async createMany(docs, userId) {
    return await OrderBooker.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await OrderBooker.findOne({ _id, ...notDeleted });
  }

  // isi vendor par yeh naam pehle se hai? (case-insensitive, deleted bhi count)
  async findByVendorAndName(vendorId, name, excludeId) {
    const vendorObjectId = toObjectId(vendorId);
    if (!vendorObjectId) return null;
    const escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const filter = {
      Vendor: vendorObjectId,
      OrderBookerName: mongoose.trusted({
        $regex: `^${escaped}$`,
        $options: "i",
      }),
    };
    const excludeObjectId = toObjectId(excludeId);
    if (excludeObjectId) filter._id = mongoose.trusted({ $ne: excludeObjectId });
    const found = await OrderBooker.findOne(filter)
      .select("_id OrderBookerName Vendor")
      .lean();
    return found;
  }

  async updateById(_id, data, userId) {
    return await OrderBooker.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await OrderBooker.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await OrderBooker.find(notDeleted)
      .populate("Vendor", "code VendorName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
