import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { objectIdIn, toObjectId, toObjectIds } from "../../../../utils/objectId.js";
import { MasterSku } from "./masterSku.model.js";

// master sku -> brand -> category -> vendor, taake vendor ka short code mil sake (SKU ka CodeRef banane ke liye)
const withVendorChain = {
  path: "Brand",
  select: "mastercode category",
  populate: {
    path: "category",
    select: "vendor",
    populate: { path: "vendor", select: "ShortCode" },
  },
};

export class MasterSkuRepository {
  async create(data) {
    const { userId, ...fields } = data;
    return await MasterSku.create({ ...fields, createdBy: userId });
  }

  async insertMany(docs, session) {
    return await MasterSku.insertMany(docs, { session, ordered: true });
  }

  async findById(_id) {
    // Old rows may omit softDelete; false-only miss matches list/update.
    return await MasterSku.findOne({ _id, ...notDeleted });
  }

  async findByIdWithVendor(_id) {
    return await MasterSku.findOne({ _id, ...notDeleted })
      .populate(withVendorChain)
      .lean();
  }

  // sanitizeFilter on hai, is liye $in wali value par trusted() lagana zaroori hai
  async findByIdsWithVendor(ids) {
    return await MasterSku.find({
      _id: objectIdIn(ids) ?? undefined,
      ...notDeleted,
    })
      .populate(withVendorChain)
      .lean();
  }

  // is brand ka sab se bada code. Delete hui master skus bhi gino, taake purana code dobara na mile.
  // createdAt ke bajaye code se sort: brand badalne par master sku purani createdAt ke saath naye brand me aati hai.
  // numericOrdering se "100" > "99" sahi sort hota hai
  async findLastCode(brand, session) {
    const last = await MasterSku.findOne({ Brand: brand }, { code: 1 })
      .collation({ locale: "en", numericOrdering: true })
      .sort({ code: -1 })
      .session(session ?? null)
      .lean();
    return last?.code;
  }

  // pairs = [{ Brand, MasterSkuName }]. soft deleted bhi check hote hain kyunke unique index un par bhi hai
  async findExisting(pairs) {
    return await MasterSku.find(
      {
        $or: pairs.map(({ Brand, MasterSkuName }) => ({ Brand, MasterSkuName })),
      },
      { Brand: 1, MasterSkuName: 1 },
    ).lean();
  }

  async updateById(data) {
    // client code nahi bhej sakta (validation reject karti hai), service sirf brand badalne par naya code deti hai
    const { _id, userId, ...fields } = data;
    return await MasterSku.findByIdAndUpdate(
      _id,
      { ...fields, updatedBy: userId },
      { returnDocument: 'after', runValidators: true },
    );
  }

  async deleteById(data) {
    return await MasterSku.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        updatedBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await MasterSku.find()
      .populate({
        path: "Brand",
        select: "code BrandName mastercode category",
        populate: {
          path: "category",
          select: "code CategoryName vendor",
          populate: { path: "vendor", select: "code VendorName" },
        },
      })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
