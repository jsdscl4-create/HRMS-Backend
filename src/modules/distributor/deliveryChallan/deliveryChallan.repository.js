import mongoose from "mongoose";
import {
  idOf,
  objectIdIn,
  refIdMatch,
  toObjectId,
  toObjectIds,
} from "../../../utils/objectId.js";
import StockModal from "../../../model/stock.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { DistributorSaleOrder } from "../saleOrder/saleOrder.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { OrderDc } from "./deliveryChallan.model.js";

const withDetails = (query) =>
  query
    .populate(
      "Distrbutor",
      "DistrbutorSystemCode DistrbutorName City",
    )
    .populate("Location", "code LocationName")
    .populate("Store", "code StoreName")
    .populate("Transporter", "code TransporterName")
    .populate(
      "DCData.product",
      "code ProductCode ProductName OpeningRate RetailPrice",
    )
    .populate("createdBy", "firstname");

const orderQty = (row) => {
  const total = Number(row?.totalBox);
  if (Number.isFinite(total) && total > 0) return total;
  const box = Number(row?.BOX);
  if (Number.isFinite(box) && box > 0) return box;
  return (Number(row?.carton) || 0) + (Number(row?.box) || 0);
};

const deliveredQty = (row) => {
  const delivered = Number(row?.DeliveredBox);
  if (Number.isFinite(delivered) && delivered > 0) return delivered;
  return orderQty(row);
};

export class DeliveryChallanRepository {
  async findDistributorById(_id) {
    return await Distributor.findById(_id).select("_id").lean();
  }

  async findProductsByIds(ids = []) {
    if (!ids.length) return [];
    return await Sku.find({
      _id: objectIdIn(ids) ?? undefined,
    })
      .select("ProductName TPPurchase OpeningRate BoxinCarton PcsinBox")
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

  async findLastDcCode(session) {
    return findMaxNumericCode(OrderDc, "DCCode", { session });
  }

  async create(data, session) {
    const [created] = await OrderDc.create([data], { session });
    return created;
  }

  async findById(_id, session) {
    return await OrderDc.findById(_id).session(session ?? null);
  }

  async findDetailedById(_id) {
    return await withDetails(OrderDc.findById(_id)).lean();
  }

  async findAll() {
    return await withDetails(OrderDc.find({}).sort({ createdAt: -1 })).lean();
  }

  /** Delivered DCs for one distributor (invoice form DC picker). */
  async findDeliveredByDistributor(distributorId) {
    const distributor = refIdMatch(distributorId);
    if (!distributor) return [];
    return await OrderDc.find({
      Distrbutor: distributor,
      PostStatus: "Delivered",
    })
      .select(
        "DCCode DCDate Store Distrbutor PostStatus Biltytype BiltyAmount BiltyNumber DCData",
      )
      .populate("Store", "code StoreName")
      .populate(
        "DCData.product",
        "code ProductCode ProductName OpeningRate RetailPrice",
      )
      .sort({ createdAt: -1 })
      .lean();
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
      filter.$or = [{ DCCode: regex() }, { BiltyNumber: regex() }];
    }
    return filter;
  }

  /** Lightweight list rows (DCData kept for length; no product populate). */
  listQuery(search) {
    return OrderDc.find(this.listFilter(search))
      .select(
        "DCDate DCCode Store Distrbutor PostStatus BiltyNumber DCData createdAt",
      )
      .populate(
        "Distrbutor",
        "DistrbutorSystemCode DistrbutorName City",
      )
      .populate("Store", "code StoreName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 });
  }

  /** Offset page; page is 1-based. Optional search. */
  async findPage({ page = 1, limit = 25, search } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;
    const filter = this.listFilter(search);

    const [total, data] = await Promise.all([
      OrderDc.countDocuments(filter),
      this.listQuery(search).skip(skip).limit(safeLimit).lean(),
    ]);

    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async findSaleOrdersByCodes(orderCodes = [], session) {
    if (!orderCodes.length) return [];
    return await DistributorSaleOrder.find({
      OrderCode: mongoose.trusted({ $in: orderCodes }),
    })
      .session(session ?? null)
      .lean();
  }

  async findOpenSaleOrdersByDistributor(distributorId) {
    return await DistributorSaleOrder.find({
      Distrbutor: refIdMatch(distributorId) ?? distributorId,
      PostStatus: mongoose.trusted({ $in: ["Accepted", "Process"] }),
    })
      .populate(
        "OrderData.product",
        "code ProductCode ProductName OpeningRate RetailPrice BoxinCarton PcsinBox",
      )
      .sort({ createdAt: -1 })
      .lean();
  }

  async findDcLinesByOrderCodes(orderCodes = [], session, excludeId) {
    if (!orderCodes.length) return [];
    const filter = {
      "DCData.Order": mongoose.trusted({ $in: orderCodes }),
      PostStatus: mongoose.trusted({ $ne: "Cancelled" }),
    };
    if (excludeId) {
      filter._id = mongoose.trusted({ $ne: excludeId });
    }
    return await OrderDc.find(filter)
      .select("DCData PostStatus")
      .session(session ?? null)
      .lean();
  }

  async updateSaleOrderStatusByCode(OrderCode, PostStatus, session) {
    return await DistributorSaleOrder.findOneAndUpdate(
      { OrderCode },
      { $set: { PostStatus } },
      { returnDocument: 'after', session },
    ).lean();
  }

  async updateBilty(_id, data, session) {
    return await OrderDc.findByIdAndUpdate(
      _id,
      {
        $set: {
          Transporter: data.Transporter,
          BiltyAmount: data.BiltyAmount ?? "",
          BiltyNumber: data.BiltyNumber ?? "",
          Biltytype: data.Biltytype ?? "",
          Status: data.Status ?? "",
          PostStatus: "Delivered",
        },
      },
      { returnDocument: 'after', session: session ?? null },
    ).lean();
  }

  async updateStatus(_id, PostStatus, session) {
    return await OrderDc.findByIdAndUpdate(
      _id,
      { $set: { PostStatus } },
      { returnDocument: 'after', session: session ?? null },
    ).lean();
  }

  async deleteById(_id, session) {
    return await OrderDc.findByIdAndDelete(_id)
      .session(session ?? null)
      .lean();
  }

  buildDeliveredMap(dcDocs = []) {
    const map = new Map();
    for (const dc of dcDocs) {
      // sirf Delivered / Invoiced count — Pending abhi deliver nahi
      if (
        dc?.PostStatus === "Cancelled" ||
        dc?.PostStatus === "Pending" ||
        !dc?.PostStatus
      ) {
        continue;
      }
      for (const row of dc.DCData || []) {
        const orderCode = String(row?.Order || "").trim();
        const productId = idOf(row?.product);
        if (!orderCode || !productId) continue;
        const key = `${orderCode}:${productId}`;
        map.set(key, (map.get(key) || 0) + deliveredQty(row));
      }
    }
    return map;
  }

  remainingForOrderLine(orderCode, row, deliveredMap) {
    const productId = idOf(row?.product);
    const ordered = orderQty(row);
    const delivered = deliveredMap.get(`${orderCode}:${productId}`) || 0;
    return Math.max(0, ordered - delivered);
  }
}
