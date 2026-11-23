import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { looseSearchPattern } from "../../../../utils/searchRegex.js";
import { Customer } from "./customer.model.js";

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
      { new: true },
    );
  }

  async deleteById(data) {
    return await Customer.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async findAll() {
    return await Customer.find(notDeleted)
      .populate("Terrotory", "code TerrotoryName")
      .populate("Vendor", "code VendorName")
      .populate("Locality", "code LocalityName")
      .populate("ChannelType", "code ChanneTypeName")
      .populate("Chanel", "code ChanneName")
      .populate("SubChannel", "code SubChanneName")
      .populate("Store", "code StoreName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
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
      .select("CutomerName CustomerName code SalesFlowRef Store")
      .populate("Store", "code StoreName")
      .sort({ CutomerName: 1 });

    if (limit != null && limit !== "") {
      const safeLimit = Math.min(500, Math.max(1, Number(limit) || 300));
      query = query.limit(safeLimit);
    }

    return query.lean();
  }
}
