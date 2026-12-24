import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { Sku } from "./sku.model.js";

export class SkuRepository {
  async create(data) {
    const { userId, ...fields } = data;
    return await Sku.create({ ...fields, createdBy: userId });
  }

  async insertMany(docs, session) {
    return await Sku.insertMany(docs, { session, ordered: true });
  }

  async findById(_id) {
    // Old rows may omit softDelete; false-only miss matches list (notDeleted).
    return await Sku.findOne({ _id, ...notDeleted });
  }

  // is master sku ka sab se bada code. Delete hue skus bhi gino, taake purana code dobara na mile.
  // createdAt ke bajaye code se sort: master sku badalne par sku purani createdAt ke saath nayi master sku me aata hai.
  // numericOrdering se "10000" > "9999" sahi sort hota hai
  async findLastCode(masterSku, session) {
    const last = await Sku.findOne({ MasterSKu: masterSku }, { code: 1 })
      .collation({ locale: "en", numericOrdering: true })
      .sort({ code: -1 })
      .session(session ?? null)
      .lean();
    return last?.code;
  }

  // rows = [{ MasterSKu, ProductName, salesFlowRef }]. soft deleted bhi check hote hain kyunke unique index un par bhi hai.
  // salesFlowRef na ho to null se match karte hain (null, field na hone ko bhi match karta hai).
  // sanitizeFilter on hai, is liye $in wali value par trusted() lagana zaroori hai
  async findExisting(rows, codeRefs = []) {
    const or = rows.map(({ MasterSKu, ProductName, salesFlowRef }) => ({
      MasterSKu,
      ProductName,
      salesFlowRef: salesFlowRef ?? null,
    }));
    if (codeRefs.length)
      or.push({ CodeRef: mongoose.trusted({ $in: codeRefs }) });
    return await Sku.find(
      { $or: or },
      { MasterSKu: 1, ProductName: 1, salesFlowRef: 1, CodeRef: 1 },
    ).lean();
  }

  async updateById(data) {
    // client code nahi bhej sakta (validation reject karti hai), service sirf master sku badalne par naya code deti hai
    const { _id, userId, ...fields } = data;
    const update = { ...fields, updatedBy: userId };
    const query = { $set: update };

    // CodeRef undefined ka matlab "ab banta hi nahi", usay null nahi balkay field hi hata do
    // (sparse unique index null ko bhi index karta hai, is liye null se duplicate error aata)
    if ("CodeRef" in fields && fields.CodeRef === undefined) {
      delete update.CodeRef;
      query.$unset = { CodeRef: "" };
    }

    return await Sku.findByIdAndUpdate(_id, query, {
      returnDocument: 'after',
      runValidators: true,
    });
  }

  async deleteById(data) {
    return await Sku.findByIdAndDelete(data?._id).lean();
  }

  async findAll() {
    return await Sku.find(notDeleted)
      .populate({
        path: "MasterSKu",
        select: "code MasterSkuName mastercode Brand",
        populate: {
          path: "Brand",
          select: "code BrandName category",
          populate: {
            path: "category",
            select: "code CategoryName vendor",
            populate: {
              path: "vendor",
              select: "code VendorName ShortCode",
            },
          },
        },
      })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }

  /**
   * Lean fields for pickers / scheme forms (no nested MasterSKU tree).
   * Optional search + limit for typeahead (PriceList etc.); omit limit for full list.
   */
  async findOptions({ search, limit, isForSND } = {}) {
    const filter = { ...notDeleted };
    const sndOnly =
      isForSND === true ||
      isForSND === "true" ||
      isForSND === 1 ||
      isForSND === "1";
    if (sndOnly) {
      // isForSND is Boolean in schema but legacy rows store "true"/"false".
      // Mongoose casts $in on a Boolean path, so match the raw stored values.
      filter.$expr = mongoose.trusted({
        $in: ["$isForSND", [true, "true", 1, "1"]],
      });
    }
    const text = String(search || "").trim();
    if (text) {
      // sanitizeFilter is on — $regex must be trusted or it is stripped.
      const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = () =>
        mongoose.trusted({
          $regex: escaped,
          $options: "i",
        });
      filter.$or = [
        { ProductName: regex() },
        { code: regex() },
        { CodeRef: regex() },
        { salesFlowRef: regex() },
      ];
    }

    let query = Sku.find(filter)
      .select(
        "ProductName code CodeRef salesFlowRef TPSale OpenSindTo ToWholSale ToDistriButor PurchaseDiscountPer isForSND IsSchemeRS",
      )
      .sort({ ProductName: 1 });

    if (limit != null && limit !== "") {
      const safeLimit = Math.min(500, Math.max(1, Number(limit) || 300));
      query = query.limit(safeLimit);
    }

    return query.lean();
  }
}
