import mongoose from "mongoose";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { objectIdIn } from "../../../utils/objectId.js";
import { distributorRefFilter } from "../../../utils/userCityScope.js";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { OrderDc } from "../deliveryChallan/deliveryChallan.model.js";
import { DistributorSaleOrder } from "./saleOrder.model.js";

const withDetails = (query) =>
  query
    .populate(
      "Distrbutor",
      "DistrbutorSystemCode DistrbutorName City CreditLimit CreditDays checkCredit",
    )
    .populate(
      "OrderData.product",
      "code ProductCode ProductName OpeningRate RetailPrice BoxinCarton PcsinBox",
    )
    .populate("createdBy", "firstname");

export class SaleOrderRepository {
  async findDistributorById(_id) {
    return await Distributor.findById(_id).lean();
  }

  async findProductsByIds(ids) {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return [];
    return await Sku.find({ _id: idFilter })
      .select("isForSND ProductName")
      .lean();
  }

  async findLastOrderCode(session) {
    return findMaxNumericCode(DistributorSaleOrder, "OrderCode", { session });
  }

  async create(data, session) {
    const [created] = await DistributorSaleOrder.create([data], { session });
    return created;
  }

  async findDetailedById(_id) {
    return await withDetails(DistributorSaleOrder.findById(_id)).lean();
  }

  async findAll(distributorIds) {
    return await withDetails(
      DistributorSaleOrder.find(distributorRefFilter(distributorIds)).sort({
        OrderCode: -1,
      }),
    ).lean();
  }

  listFilter(search, distributorIds) {
    const filter = { ...distributorRefFilter(distributorIds) };
    const text = String(search || "").trim();
    if (text) {
      const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.OrderCode = mongoose.trusted({
        $regex: escaped,
        $options: "i",
      });
    }
    return filter;
  }

  /** Lightweight list rows (no OrderData) for /DistributorSaleOrderListPage. */
  listQuery(search, distributorIds) {
    return DistributorSaleOrder.find(this.listFilter(search, distributorIds))
      .select("-OrderData")
      .populate(
        "Distrbutor",
        "DistrbutorSystemCode DistrbutorName City CreditLimit CreditDays checkCredit",
      )
      .populate("createdBy", "firstname")
      .sort({ OrderCode: -1 });
  }

  /** Offset page; page is 1-based. Optional search. */
  async findPage({ page = 1, limit = 25, search, distributorIds } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;
    const filter = this.listFilter(search, distributorIds);

    const [total, data] = await Promise.all([
      DistributorSaleOrder.countDocuments(filter),
      this.listQuery(search, distributorIds).skip(skip).limit(safeLimit).lean(),
    ]);

    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async updateStatus(_id, PostStatus) {
    return await DistributorSaleOrder.findByIdAndUpdate(
      _id,
      { $set: { PostStatus } },
      { returnDocument: 'after' },
    ).lean();
  }

  async findById(_id, session) {
    return await DistributorSaleOrder.findById(_id)
      .session(session ?? null)
      .lean();
  }

  async findActiveDcByOrderCode(orderCode, session) {
    const code = String(orderCode || "").trim();
    if (!code) return null;
    return await OrderDc.findOne({
      "DCData.Order": code,
      PostStatus: mongoose.trusted({ $ne: "Cancelled" }),
    })
      .select("_id DCCode PostStatus")
      .session(session ?? null)
      .lean();
  }

  async deleteById(_id, session) {
    return await DistributorSaleOrder.findByIdAndDelete(_id)
      .session(session ?? null)
      .lean();
  }
}
