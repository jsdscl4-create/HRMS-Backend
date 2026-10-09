import mongoose from "mongoose";
import { OrderBooker } from "./orderBooker.model.js";

export class OrderBookerRepository {
  async create(data, userId) {
    const doc = { ...data, createdBy: userId };
    fetch('http://127.0.0.1:7269/ingest/4276864d-6e11-41e0-9cb4-45ea3cb3aaad', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': 'ad923f' }, body: JSON.stringify({ sessionId: 'ad923f', runId: 'pre-fix', hypothesisId: 'E', location: 'orderBooker.repository.js:create', message: 'schema vs insert doc', data: { schemaHasCode: !!OrderBooker.schema.path('code'), schemaPaths: Object.keys(OrderBooker.schema.paths), insertHasCode: 'code' in doc, insertCode: doc.code ?? null, collection: OrderBooker.collection.collectionName }, timestamp: Date.now() }) }).catch(() => { });
    // #endregion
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
    return await OrderBooker.findOne({ _id, softDelete: false });
  }

  // isi vendor par yeh naam pehle se hai? (case-insensitive, deleted bhi count)
  async findByVendorAndName(vendorId, name, excludeId) {
    const escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const filter = {
      Vendor: new mongoose.Types.ObjectId(String(vendorId)),
      OrderBookerName: mongoose.trusted({
        $regex: `^${escaped}$`,
        $options: "i",
      }),
    };
    if (excludeId) filter._id = mongoose.trusted({ $ne: excludeId });
    const found = await OrderBooker.findOne(filter)
      .select("_id OrderBookerName Vendor")
      .lean();
    return found;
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
