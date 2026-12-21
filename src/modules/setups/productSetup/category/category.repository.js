import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { objectIdIn, toObjectId, toObjectIds } from "../../../../utils/objectId.js";
import { Category } from "./category.model.js";

export class CategoryRepository {
  async create(data) {
    const { userId, ...fields } = data;
    return await Category.create({ ...fields, createdBy: userId });
  }

  async insertMany(docs, session) {
    return await Category.insertMany(docs, { session, ordered: true });
  }

  async findById(_id) {
    return await Category.findOne({ _id, ...notDeleted });
  }

  // category ids ki list se categories (mastercode ke saath), delete hui categories nahi
  async findByIds(ids) {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return [];

    return await Category.find(
      { _id: idFilter, ...notDeleted },
      { code: 1, CategoryName: 1, mastercode: 1 },
    ).lean();
  }

  // is vendor ka sab se bada code. Delete hui categories bhi gino, taake purana code dobara na mile.
  // createdAt ke bajaye code se sort: vendor badalne par category purani createdAt ke saath naye vendor me aati hai.
  // numericOrdering se "100" > "99" sahi sort hota hai
  async findLastCode(vendor, session) {
    const last = await Category.findOne({ vendor }, { code: 1 })
      .collation({ locale: "en", numericOrdering: true })
      .sort({ code: -1 })
      .session(session ?? null)
      .lean();
    return last?.code;
  }

  // pairs = [{ vendor, CategoryName }]. soft deleted bhi check hote hain kyunke unique index un par bhi hai
  async findExisting(pairs) {
    return await Category.find(
      {
        $or: pairs.map(({ vendor, CategoryName }) => ({ vendor, CategoryName })),
      },
      { vendor: 1, CategoryName: 1 },
    ).lean();
  }

  async updateById(data) {
    // client code nahi bhej sakta (validation reject karti hai), service sirf vendor badalne par naya code deti hai
    const { _id, userId, ...fields } = data;
    return await Category.findByIdAndUpdate(
      _id,
      { ...fields, updatedBy: userId },
      { returnDocument: 'after', runValidators: true },
    );
  }

  async deleteById(data) {
    return await Category.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        updatedBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Category.find()
      .populate("vendor", "code VendorName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
