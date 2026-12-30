import mongoose from "mongoose";
import {
  idMatchList,
  idOf,
  objectIdIn,
  refIdMatch,
  toObjectId,
  toObjectIds,
} from "../../../utils/objectId.js";
import StockModal from "../../../model/stock.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { Store } from "../../setups/userSetups/store/store.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { DistributorSaleOrder } from "../saleOrder/saleOrder.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import {
  CLOSED_SALE_ORDER_STATUSES,
  dcDeliveredQty,
  remainingForOrderLine as remainingQtyForOrderLine,
} from "../../../utils/saleOrderDeliveryStatus.js";
import { OrderDc } from "./deliveryChallan.model.js";

const withDetails = (query) =>
  query
    .populate(
      "Distrbutor",
      "DistrbutorSystemCode DistrbutorName City Type",
    )
    .populate("Location", "code LocationName")
    .populate("Store", "code StoreName")
    .populate("Transporter", "code TransporterName")
    .populate(
      "DCData.product",
      "code ProductCode ProductName OpeningRate RetailPrice",
    )
    .populate("createdBy", "firstname");

export class DeliveryChallanRepository {
  async findDistributorById(_id) {
    return await Distributor.findById(_id).select("_id").lean();
  }

  async findStoreById(_id) {
    return await Store.findById(_id).select("StockWithoutTax StoreName").lean();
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

  async findStocksByStoreLocation(Store, Location) {
    const stores = idMatchList([Store]);
    const locations = idMatchList([Location]);
    if (!stores.length || !locations.length) return [];
    return StockModal.collection
      .find({
        Store: { $in: stores },
        Location: { $in: locations },
      })
      .project({
        Product: 1,
        ProductName: 1,
        Store: 1,
        Location: 1,
        TotalQuantity: 1,
      })
      .toArray();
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

  async markSentToSnd(_id) {
    return await OrderDc.findByIdAndUpdate(
      _id,
      { DCsend: true },
      { returnDocument: "after" },
    );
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
        "DCCode DCDate Store Location Distrbutor PostStatus Biltytype BiltyAmount BiltyNumber DCData",
      )
      .populate("Store", "code StoreName Location")
      .populate("Location", "code LocationName")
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
      PostStatus: mongoose.trusted({ $nin: CLOSED_SALE_ORDER_STATUSES }),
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
      if (dc?.PostStatus === "Cancelled" || !dc?.PostStatus) {
        continue;
      }
      for (const row of dc.DCData || []) {
        const orderCode = String(row?.Order || "").trim();
        const productId = idOf(row?.product);
        if (!orderCode || !productId) continue;
        const key = `${orderCode}:${productId}`;
        map.set(key, (map.get(key) || 0) + dcDeliveredQty(row));
      }
    }
    return map;
  }

  remainingForOrderLine(orderCode, row, deliveredMap) {
    return remainingQtyForOrderLine(orderCode, row, deliveredMap);
  }
}
