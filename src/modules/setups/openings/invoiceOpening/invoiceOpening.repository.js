import mongoose from "mongoose";
import { InvoiceOpening } from "./invoiceOpening.model.js";

const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

const withCreator = (query) => query.populate("createdBy", "firstname");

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
      { new: true },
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
      { new: true },
    );
  }

  async deleteById(data) {
    return await InvoiceOpening.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async findAll() {
    return await withCreator(
      InvoiceOpening.find(notDeleted).sort({ _id: -1 }),
    ).lean();
  }
}
