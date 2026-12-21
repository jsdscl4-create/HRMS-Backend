import mongoose from "mongoose";
import { InvoiceOpening } from "./invoiceOpening.model.js";
import { REFS } from "../../../../model/user.model.js";

const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

const withCreator = (query) => query.populate("createdBy", "firstname")
  .populate({ path: "InvoiceData.Client", model: REFS.customer });

export class InvoiceOpeningRepository {
  async create(data) {
    return await InvoiceOpening.create({
      DateStart: data?.DateStart,
      DateEnd: data?.DateEnd,
      InvoiceData: data?.InvoiceData,
      createdBy: data?.userId,
    });
  }

  async findById(_id) {
    return await InvoiceOpening.findById(_id);
  }

  async findDetailedById(_id) {
    return await withCreator(InvoiceOpening.findById(_id)).lean();
  }

  async findActiveByDateRange(DateStart, DateEnd) {
    return await InvoiceOpening.findOne({
      DateStart,
      DateEnd,
      ...notDeleted,
    });
  }

  async appendInvoices(data) {
    return await InvoiceOpening.findByIdAndUpdate(
      data?._id,
      {
        $push: { InvoiceData: { $each: data?.InvoiceData || [] } },
        $set: { createdBy: data?.userId },
      },
      { returnDocument: 'after' },
    );
  }

  async updateById(data) {
    return await InvoiceOpening.findByIdAndUpdate(
      data?._id,
      {
        DateStart: data?.DateStart,
        DateEnd: data?.DateEnd,
        InvoiceData: data?.InvoiceData,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async deleteById(data) {
    return await InvoiceOpening.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await withCreator(
      InvoiceOpening.find(notDeleted).sort({ _id: -1 }),
    ).lean();
  }

  async findInvoiceLines(excludeId) {
    const filter = { ...notDeleted };
    if (excludeId) {
      filter._id = mongoose.trusted({ $ne: excludeId });
    }
    const records = await InvoiceOpening.find(filter, { InvoiceData: 1 }).lean();
    return records.flatMap((record) => record.InvoiceData || []);
  }
}
