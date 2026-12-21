import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { objectIdIn, toObjectId, toObjectIds } from "../../../../utils/objectId.js";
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
    return await Vendor.findOne({ _id, ...notDeleted });
  }

  async findLastCode(session) {
    // Use highest numeric code (include soft-deleted) — createdAt sort can reuse codes.
    const rows = await Vendor.find({}, { code: 1 })
      .session(session ?? null)
      .lean();
    let best = null;
    let bestSeq = -1;
    rows.forEach((row) => {
      const seq = Number(String(row.code ?? "").replace(/\D/g, "")) || 0;
      if (seq > bestSeq) {
        bestSeq = seq;
        best = row.code;
      }
    });
    return best;
  }

  // soft deleted bhi check hote hain kyunke unique index un par bhi laga hai.
  async findExisting(
    { VendorName = [], ShortCode = [], salesFlowRef = [] },
    session,
  ) {
    const or = [];
    const pushIn = (field, list) => {
      const values = [
        ...new Set(
          (list || []).map((v) => String(v).trim()).filter(Boolean),
        ),
      ];
      if (!values.length) return;
      or.push({ [field]: mongoose.trusted({ $in: values }) });
    };
    pushIn("VendorName", VendorName);
    pushIn("ShortCode", ShortCode);
    pushIn("salesFlowRef", salesFlowRef);
    if (!or.length) return [];

    return await Vendor.find(
      { $or: or },
      { VendorName: 1, ShortCode: 1, salesFlowRef: 1, softDelete: 1, code: 1 },
    )
      .session(session ?? null)
      .lean();
  }

  /** Free unique keys on soft-deleted rows so ShortCode / name / salesFlowRef can be reused. */
  async releaseUniqueFields(docs, session) {
    const list = Array.isArray(docs) ? docs : [];
    for (const doc of list) {
      const id = String(doc._id);
      const stamp = `__del__${id}`;
      const patch = {};
      if (doc.VendorName && !String(doc.VendorName).includes("__del__")) {
        patch.VendorName = `${doc.VendorName}${stamp}`;
      }
      if (doc.ShortCode && !String(doc.ShortCode).includes("__del__")) {
        patch.ShortCode = `${doc.ShortCode}${stamp}`;
      }
      if (doc.salesFlowRef && !String(doc.salesFlowRef).includes("__del__")) {
        patch.salesFlowRef = `${doc.salesFlowRef}${stamp}`;
      }
      if (!Object.keys(patch).length) continue;
      await Vendor.updateOne(
        { _id: doc._id },
        { $set: patch },
        { session: session ?? null },
      );
    }
  }

  // vendor ids ki list se vendors (code ke saath), delete hue vendors nahi
  async findByIds(ids) {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return [];

    return await Vendor.find(
      { _id: idFilter, ...notDeleted },
      { code: 1, VendorName: 1 },
    ).lean();
  }

  async updateById(data) {
    // code kabhi update nahi hota
    const { _id, userId, code, ...fields } = data;
    return await Vendor.findByIdAndUpdate(
      _id,
      { ...fields, updatedBy: userId },
      { returnDocument: 'after', runValidators: true },
    );
  }

  async deleteById(data) {
    const id = String(data?._id ?? "");
    const current = await Vendor.findById(data?._id).lean();
    if (!current) return null;
    return await Vendor.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        updatedBy: data?.userId,
        // keep unique indexes free for new vendors with same ShortCode / name / ref
        VendorName: `${current.VendorName}__del__${id}`,
        ShortCode: `${current.ShortCode}__del__${id}`,
        salesFlowRef: `${current.salesFlowRef}__del__${id}`,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Vendor.find()
      .populate("Store", "code StoreName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
