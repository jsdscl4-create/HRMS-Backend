import mongoose from "mongoose";
import StockModal from "../../../model/stock.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import { notDeleted } from "../../../utils/notDeleted.js";
import { objectIdIn } from "../../../utils/objectId.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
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
      returnDocument: 'after',
      session,
    });
  }

  async findLastCode(session) {
    return findMaxNumericCode(Rc, "RcCode", { session });
  }

  withDetails(query) {
    return query
      .populate("Vendor", "code VendorName")
      .populate("Store", "code StoreName")
      .populate("Location", "code LocationName")
      .populate(
        "RcData.productId",
        "code ProductName mastercode TPPurchase OpeningRate BoxinCarton PcsinBox PurchaseDiscountPer SaleTaxPercent RetailPrice",
      )
      .populate("createBy", "firstname lastname username");
  }

  async findDetailedById(_id) {
    return await this.withDetails(Rc.findById(_id)).lean();
  }

  async findAll() {
    return await this.withDetails(Rc.find({}).sort({ createdAt: -1 })).lean();
  }

  listFilter(search) {
    const filter = {};
    const text = String(search || "").trim();
    if (text) {
      const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = () =>
        mongoose.trusted({
          $regex: escaped,
          $options: "i",
        });
      filter.$or = [{ RcCode: regex() }, { SalesFlowRef: regex() }];
    }
    return filter;
  }

  /** Lightweight list rows (RcData kept for length; no product populate). */
  listQuery(search) {
    return Rc.find(this.listFilter(search))
      .select(
        "RcDate RcCode SalesFlowRef Vendor Store Location PostStatus RcData createdAt",
      )
      .populate("Vendor", "code VendorName")
      .populate("Store", "code StoreName")
      .populate("Location", "code LocationName")
      .populate("createBy", "firstname lastname username")
      .sort({ createdAt: -1 });
  }

  /** Offset page; page is 1-based. Optional search. */
  async findPage({ page = 1, limit = 25, search } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;
    const filter = this.listFilter(search);

    const [total, data] = await Promise.all([
      Rc.countDocuments(filter),
      this.listQuery(search).skip(skip).limit(safeLimit).lean(),
    ]);

    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async findProductsByIds(ids) {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return [];
    return await Sku.find({
      _id: idFilter,
      ...notDeleted,
    })
      .select(
        "code ProductName TPPurchase OpeningRate BoxinCarton PcsinBox PurchaseDiscountPer SaleTaxPercent RetailPrice",
      )
      .lean();
  }

  async findStock(filter, session) {
    return findStockByProductOrName(StockModal, filter, session);
  }

  async createStock(data, session) {
    const [created] = await StockModal.create([data], { session });
    return created;
  }

  async updateStockById(_id, data, session) {
    return await StockModal.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      session,
    });
  }
}
