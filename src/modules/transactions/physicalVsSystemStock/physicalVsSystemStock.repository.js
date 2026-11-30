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

  async deleteById(id) {
    return PhysicalVsSystemStock.findByIdAndDelete(id);
  }
}

export const physicalVsSystemStockRepository =
  new PhysicalVsSystemStockRepository();
