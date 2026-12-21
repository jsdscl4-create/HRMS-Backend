import mongoose from "mongoose";
import { Product } from "../../../../model/product.model.js";
import { OpeningInventory } from "./openingInventory.model.js";
import { REFS } from "../../../../model/user.model.js";

const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

const withDetails = (query) =>
  query
    .populate({ path: "InvoetoryData.product", model: Product })
    .populate({ path: "InvoetoryData.Location", model: REFS.location })
    .populate({ path: "InvoetoryData.Store", model: REFS.store })
    .populate("createdBy", "firstname");

export class OpeningInventoryRepository {
  async create(data) {
    return await OpeningInventory.create({
      DateStart: data?.DateStart,
      DateEnd: data?.DateEnd,
      InvoetoryData: data?.InvoetoryData,
      Status: data?.Status,
      createdBy: data?.userId,
    });
  }

  async findById(_id) {
    return await OpeningInventory.findById(_id);
  }

  async findDetailedById(_id) {
    return await withDetails(OpeningInventory.findById(_id)).lean();
  }

  async findActiveByDateRange(DateStart, DateEnd) {
    return await OpeningInventory.findOne({
      DateStart,
      DateEnd,
      ...notDeleted,
    });
  }

  async appendInventory(data) {
    return await OpeningInventory.findByIdAndUpdate(
      data?._id,
      {
        $push: { InvoetoryData: { $each: data?.InvoetoryData || [] } },
        $set: { createdBy: data?.userId },
      },
      { returnDocument: 'after' },
    );
  }

  async updateById(data) {
    return await OpeningInventory.findByIdAndUpdate(
      data?._id,
      {
        DateStart: data?.DateStart,
        DateEnd: data?.DateEnd,
        InvoetoryData: data?.InvoetoryData,
        Status: data?.Status,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async updateStatus(data) {
    return await OpeningInventory.findByIdAndUpdate(
      data?._id,
      {
        Status: data?.Status,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async deleteById(data) {
    return await OpeningInventory.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await withDetails(
      OpeningInventory.find(notDeleted).sort({ _id: -1 }),
    ).lean();
  }

  /** List rows only — no populate / no line payload (avoids UI freeze). */
  async findAllSummary() {
    return OpeningInventory.aggregate([
      { $match: notDeleted },
      { $sort: { _id: -1 } },
      {
        $project: {
          DateStart: 1,
          DateEnd: 1,
          Status: 1,
          totalInventory: {
            $size: { $ifNull: ["$InvoetoryData", []] },
          },
        },
      },
    ]);
  }

  async findYears() {
    return await OpeningInventory.find(notDeleted)
      .select("DateStart DateEnd Status")
      .sort({ _id: -1 })
      .lean();
  }
}
