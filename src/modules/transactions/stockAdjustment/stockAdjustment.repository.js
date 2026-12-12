import mongoose from "mongoose";
import { notDeleted } from "../../../utils/notDeleted.js";
import { objectIdIn, toObjectId, toObjectIds } from "../../../utils/objectId.js";
import StockModal from "../../../model/stock.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { StockAdjustment } from "./stockAdjustment.model.js";

const withDetails = (query) =>
  query
    .populate("Store", "code StoreName")
    .populate("Location", "code LocationName")
    .populate(
      "AdjustmentData.product",
      "code ProductName mastercode BoxinCarton PcsinBox TPPurchase OpeningRate",
    )
    .populate("createdBy", "firstname lastname username")
    .populate("updatedBy", "firstname");

export class StockAdjustmentRepository {
  async create(data, userId, session) {
    const [created] = await StockAdjustment.create(
      [{ ...data, createdBy: userId }],
      { session },
    );
    return created;
  }

  async findById(_id, session) {
    return await StockAdjustment.findById(_id).session(session ?? null);
  }

  async updateById(_id, data, session) {
    return await StockAdjustment.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }

  async deleteById(_id, session) {
    return await StockAdjustment.findByIdAndDelete(_id, { session });
  }

  async findLastAdjustmentNumber(session) {
    const last = await StockAdjustment.findOne({}, { AdjustmentNumber: 1 })
      .sort({ _id: -1 })
      .session(session ?? null)
      .lean();
    return last?.AdjustmentNumber;
  }

  async findDetailedById(_id) {
    return await withDetails(StockAdjustment.findById(_id)).lean();
  }

  async findDetailedByIds(ids) {
    const objectIds = toObjectIds(ids);
    if (!objectIds?.length) return [];
    return await withDetails(
      StockAdjustment.find({ _id: { $in: objectIds } }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      StockAdjustment.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  async findProductsByIds(ids) {
    return await Sku.find({
      _id: objectIdIn(ids) ?? undefined,
      ...notDeleted,
    })
      .select("ProductName TPPurchase OpeningRate BoxinCarton PcsinBox")
      .lean();
  }

  async findStock(filter, session) {
    return findStockByProductOrName(StockModal, filter, session);
  }

  async updateStockById(_id, data, session) {
    return await StockModal.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }
}
