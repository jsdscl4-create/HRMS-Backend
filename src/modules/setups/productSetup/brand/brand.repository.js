import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { objectIdIn, toObjectId, toObjectIds } from "../../../../utils/objectId.js";
import { Brand } from "./brand.model.js";

export class BrandRepository {
  async create(data) {
    const { userId, ...fields } = data;
    return await Brand.create({ ...fields, createdBy: userId });
  }

  async insertMany(docs, session) {
    return await Brand.insertMany(docs, { session, ordered: true });
  }

  async findById(_id) {
    return await Brand.findOne({ _id, ...notDeleted });
  }

  // brand ids ki list se brands (mastercode ke saath), delete hue brands nahi
  async findByIds(ids) {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return [];

    return await Brand.find(
      { _id: idFilter, ...notDeleted },
      { code: 1, BrandName: 1, mastercode: 1 },
    ).lean();
  }

  // is category ka sab se bada code. Delete hue brands bhi gino, taake purana code dobara na mile.
  // createdAt ke bajaye code se sort: category badalne par brand purani createdAt ke saath nayi category me aata hai.
  // numericOrdering se "100" > "99" sahi sort hota hai
  async findLastCode(category, session) {
    const last = await Brand.findOne({ category }, { code: 1 })
      .collation({ locale: "en", numericOrdering: true })
      .sort({ code: -1 })
      .session(session ?? null)
      .lean();
    return last?.code;
  }

  // pairs = [{ category, BrandName }]. soft deleted bhi check hote hain kyunke unique index un par bhi hai.
  // sanitizeFilter on hai, is liye $in wali value par trusted() lagana zaroori hai
  async findExisting(pairs, codeRefs = []) {
    const or = pairs.map(({ category, BrandName }) => ({ category, BrandName }));
    if (codeRefs.length)
      or.push({ CodeRef: mongoose.trusted({ $in: codeRefs }) });
    return await Brand.find(
      { $or: or },
      { category: 1, BrandName: 1, CodeRef: 1 },
    ).lean();
  }

  async updateById(data) {
    // client code nahi bhej sakta (validation reject karti hai), service sirf category badalne par naya code deti hai
    const { _id, userId, ...fields } = data;
    return await Brand.findByIdAndUpdate(
      _id,
      { ...fields, updatedBy: userId },
      { returnDocument: 'after', runValidators: true },
    );
  }

  async deleteById(data) {
    return await Brand.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        updatedBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Brand.find()
      .populate({
        path: "category",
        select: "code CategoryName mastercode vendor",
        populate: { path: "vendor", select: "code VendorName" },
      })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
