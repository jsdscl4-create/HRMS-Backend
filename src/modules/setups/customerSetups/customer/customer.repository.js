import { notDeleted } from "../../../../utils/notDeleted.js";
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

  /** Lean fields for pickers (Knockoff, etc.). */
  async findOptions() {
    return await Customer.find(notDeleted)
      .select("CutomerName CustomerName code")
      .sort({ CutomerName: 1 })
      .lean();
  }
}
