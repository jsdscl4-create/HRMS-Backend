import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { keepPopulateId, keepPopulateIdList } from "../../../../utils/safeRef.js";
import { looseSearchPattern } from "../../../../utils/searchRegex.js";
import { Customer } from "./customer.model.js";

const sanitizeCustomerRefs = (doc) => {
  if (!doc || typeof doc !== "object") return doc;
  doc.Terrotory = keepPopulateId(doc.Terrotory);
  doc.Vendor = keepPopulateIdList(doc.Vendor);
  doc.Locality = keepPopulateId(doc.Locality);
  doc.ChannelType = keepPopulateId(doc.ChannelType);
  doc.Chanel = keepPopulateId(doc.Chanel);
  doc.SubChannel = keepPopulateId(doc.SubChannel);
  doc.Store = keepPopulateId(doc.Store);
  doc.createdBy = keepPopulateId(doc.createdBy);
  return doc;
};

export class CustomerRepository {
  async create(data) {
    return await Customer.create({ ...data, createdBy: data?.userId });
  }

  async createMany(docs, userId) {
    return await Customer.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await Customer.findOne({ _id, ...notDeleted });
  }

  // sab se aakhri banaye gaye customer ka code (deleted bhi count hota hai taake code repeat na ho)
  async findLastCode() {
    const last = await Customer.findOne({}, { code: 1 })
      .sort({ createdAt: -1 })
      .lean();
    return last?.code;
  }

  async updateById(data) {
    const { _id, userId, ...fields } = data;
    return await Customer.findByIdAndUpdate(
      _id,
      { ...fields, createdBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(data) {
    return await Customer.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    const records = await Customer.find(notDeleted)
      .sort({ createdAt: -1 })
      .lean();
    records.forEach(sanitizeCustomerRefs);
    return Customer.populate(records, [
      { path: "Terrotory", select: "code TerrotoryName" },
      { path: "Vendor", select: "code VendorName" },
      { path: "Locality", select: "code LocalityName" },
      { path: "ChannelType", select: "code ChanneTypeName" },
      { path: "Chanel", select: "code ChanneName" },
      { path: "SubChannel", select: "code SubChanneName" },
      { path: "Store", select: "code StoreName" },
      { path: "createdBy", select: "firstname" },
    ]);
  }

  /**
   * Lean fields for pickers.
   * Optional search + limit for typeahead; default limit 300 when limit is set.
   */
  async findOptions({ search, limit } = {}) {
    // Pickers show names — skip legacy rows with blank CutomerName (they sort first).
    const filter = {
      ...notDeleted,
      CutomerName: mongoose.trusted({ $regex: "\\S" }),
    };
    const text = String(search || "").trim();
    if (text) {
      // sanitizeFilter is on — $regex must be trusted or it is stripped.
      const escaped = looseSearchPattern(text);
      const regex = () =>
        mongoose.trusted({
          $regex: escaped,
          $options: "i",
        });
      filter.$and = [
        {
          $or: [
            { CutomerName: regex() },
            { code: regex() },
            { SalesFlowRef: regex() },
          ],
        },
      ];
    }

    let query = Customer.find(filter)
      .select(
        "CutomerName CustomerName code SalesFlowRef Store AdvanceTaxApply Filler",
      )
      .sort({ CutomerName: 1 });

    if (limit != null && limit !== "") {
      const safeLimit = Math.min(500, Math.max(1, Number(limit) || 300));
      query = query.limit(safeLimit);
    }

    const records = await query.lean();
    records.forEach((doc) => {
      doc.Store = keepPopulateId(doc.Store);
    });
    return Customer.populate(records, {
      path: "Store",
      select: "code StoreName",
    });
  }
}
