import { PhysicalVsSystemStock } from "./physicalVsSystemStock.model.js";

export class PhysicalVsSystemStockRepository {
  async create(data) {
    return PhysicalVsSystemStock.create(data);
  }

  async findAll() {
    return PhysicalVsSystemStock.find().sort({ DocumentNumber: -1 }).lean();
  }

  async findById(id) {
    return PhysicalVsSystemStock.findById(id);
  }

  async findByIdLean(id) {
    return PhysicalVsSystemStock.findById(id).lean();
  }

  async findLastDocumentNumber() {
    const last = await PhysicalVsSystemStock.findOne({}, { DocumentNumber: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.DocumentNumber;
  }

  /** One physical stock per calendar date (excludeId for update). */
  async findByDocumentDate(documentDate, excludeId) {
    const date = String(documentDate || "").trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const filter = {
      DocumentDate: { $regex: `^${date}` },
    };
    if (excludeId) filter._id = { $ne: excludeId };
    return PhysicalVsSystemStock.findOne(filter).lean();
  }

  async deleteById(id) {
    return PhysicalVsSystemStock.findByIdAndDelete(id);
  }
}

export const physicalVsSystemStockRepository =
  new PhysicalVsSystemStockRepository();
