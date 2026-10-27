import mongoose from "mongoose";
import { objectIdIn, toObjectId, toObjectIds } from "../../../utils/objectId.js";
import StockModal from "../../../model/stock.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { Rc } from "./rc.model.js";

export class RcRepository {
  async create(data, session) {
    const [created] = await Rc.create([data], { session });
    return created;
  }

  async findById(_id, session) {
    return await Rc.findById(_id).session(session ?? null);
  }

  async updateById(_id, data, session) {
    return await Rc.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }

  async findLastCode(session) {
    const last = await Rc.findOne({}, { RcCode: 1 })
      .sort({ _id: -1 })
      .session(session ?? null)
      .lean();
    return last?.RcCode;
  }

  withDetails(query) {
    return query
      .populate("Vendor", "code VendorName")
      .populate("Store", "code StoreName")
      .populate("Location", "code LocationName")
      .populate(
        "RcData.productId",
        "code ProductName mastercode TPPurchase BoxinCarton PcsinBox",
      )
      .populate("createBy", "firstname");
  }

  async findDetailedById(_id) {
    return await this.withDetails(Rc.findById(_id)).lean();
  }

  async findAll() {
    return await this.withDetails(Rc.find({}).sort({ createdAt: -1 })).lean();
  }

  async findProductsByIds(ids) {
    return await Sku.find({
      _id: objectIdIn(ids) ?? undefined,
      softDelete: false,
    })
      .select("ProductName TPPurchase OpeningRate BoxinCarton PcsinBox")
      .lean();
  }

  async findStock(filter, session) {
    return await StockModal.findOne(filter).session(session ?? null);
  }

  async createStock(data, session) {
    const [created] = await StockModal.create([data], { session });
    return created;
  }

  async updateStockById(_id, data, session) {
    return await StockModal.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }
}
