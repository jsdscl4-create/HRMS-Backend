import mongoose from "mongoose";
import {
  idIn,
  objectIdIn,
  refIdMatch,
  toObjectId,
} from "../../../utils/objectId.js";
import { notDeleted } from "../../../utils/notDeleted.js";
import StockModal from "../../../model/stock.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { Customer } from "../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { Location } from "../../setups/userSetups/location/location.model.js";
import { Store } from "../../setups/userSetups/store/store.model.js";
import { SalesInvoice } from "./salesInvoice.model.js";

// Invoice numbers are numeric strings of varying length ("01" … "10000").
const numericCollation = { locale: "en", numericOrdering: true };

const withDetails = (query) =>
  query
    .populate("Client", "code CutomerName ShopOwner")
    .populate("OrderBooker", "MasterCode OrderBookerName OrderBookerCode")
    .populate("Store", "code StoreName")
    .populate("Location", "code LocationName")
    .populate(
      "SalesData.product",
      "code ProductName mastercode BoxinCarton PcsinBox TPSale TPPurchase OpeningRate",
    )
    .populate("createdBy", "firstname lastname username");

export class SalesInvoiceRepository {
  async create(data, userId, session) {
    const [created] = await SalesInvoice.create(
      [{ ...data, createdBy: userId }],
      { session },
    );
    return created;
  }

  async createMany(docs, session) {
    return await SalesInvoice.create(docs, { session, ordered: true });
  }

  async findById(_id, session) {
    return await SalesInvoice.findById(_id).session(session ?? null);
  }

  async findBySalesInvoiceNumber(invoiceNumber) {
    return await SalesInvoice.findOne({ SalesInvoice: invoiceNumber }).lean();
  }

  async findBySalesFlowRef(salesFlowRef) {
    const ref = String(salesFlowRef ?? "").trim();
    if (!ref) return null;
    return await SalesInvoice.findOne({ SalesFlowRef: ref }).lean();
  }

  async updateById(_id, data, session) {
    return await SalesInvoice.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      session,
    });
  }

  async findLastSalesInvoiceCode(session) {
    return findMaxNumericCode(SalesInvoice, "SalesInvoice", { session });
  }

  async findCustomerById(_id) {
    return await Customer.findOne({ _id, ...notDeleted })
      .select("code CutomerName SalesFlowRef Store")
      .lean();
  }

  async findCustomersByIds(ids) {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return [];
    return await Customer.find({
      _id: idFilter,
      ...notDeleted,
    })
      .select("code CutomerName SalesFlowRef Store")
      .lean();
  }

  async findOrderBookerById(_id) {
    return await OrderBooker.findOne({ _id, ...notDeleted })
      .select("MasterCode OrderBookerName")
      .lean();
  }

  async findStoreById(_id) {
    return await Store.findOne({ _id, ...notDeleted })
      .select("code StoreName Location StockWithoutTax")
      .lean();
  }

  async findLocationById(_id) {
    return await Location.findOne({ _id, ...notDeleted })
      .select("code LocationName")
      .lean();
  }

  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
  }

  async createVoucher(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  async deleteVoucherByNumber(VoucherNumber, session) {
    return await Voucher.findOneAndDelete({ VoucherNumber }).session(
      session ?? null,
    );
  }

  async deleteById(_id, session) {
    return await SalesInvoice.findByIdAndDelete(_id).session(session ?? null);
  }

  async findDetailedById(_id) {
    return await withDetails(SalesInvoice.findById(_id)).lean();
  }

  async findDetailedByIds(ids) {
    return await withDetails(
      SalesInvoice.find({
        _id: objectIdIn(ids) ?? undefined,
      }).sort({ createdAt: -1 }),
    ).lean();
  }

  listFilter(search, status) {
    const filter = {};
    if (status === "draft") filter.PostStatus = mongoose.trusted({ $ne: true });
    else if (status === "posted") filter.PostStatus = true;
    const text = String(search || "").trim();
    if (text) {
      const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = () =>
        mongoose.trusted({
          $regex: escaped,
          $options: "i",
        });
      filter.$or = [{ SalesInvoice: regex() }, { SalesFlowRef: regex() }];
    }
    return filter;
  }

  listQuery(search, status) {
    // Keep only money fields on SalesData for list totals — full product
    // populate blows the JSON payload (RangeError: Invalid string length).
    // Use findDetailedById / findDetailedByIds for edit/view lines.
    return SalesInvoice.find(this.listFilter(search, status))
      .select(
        "SalesInvoice SalesFlowRef SalesInvoiceDate Client OrderBooker Store Location PostStatus StockDeducted VoucherRef TotalAmount RecivedAmount RemainingAmount TTS Shortage Remarks createdBy createdAt SalesData.TotalValueExclGst SalesData.Gst SalesData.netAmunt",
      )
      .populate("Client", "code CutomerName ShopOwner")
      .populate("OrderBooker", "MasterCode OrderBookerName OrderBookerCode")
      .populate("Store", "code StoreName")
      .populate("Location", "code LocationName")
      .populate("createdBy", "firstname lastname username")
      .sort({ createdAt: -1 });
  }

  async findAll() {
    return await this.listQuery().lean();
  }

  /** Offset page for /SalesInvoice table. page is 1-based. Optional search. */
  async findPage({ page = 1, limit = 25, search, status } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;
    const filter = this.listFilter(search, status);

    const [total, data] = await Promise.all([
      SalesInvoice.countDocuments(filter),
      this.listQuery(search, status).skip(skip).limit(safeLimit).lean(),
    ]);

    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  /** Posted open invoices for one client (customer cheque invoice picker). */
  async findOpenByClient(clientId) {
    const client = refIdMatch(clientId);
    if (!client) return [];
    return await SalesInvoice.find({
      Client: client,
      PostStatus: true,
      RemainingAmount: mongoose.trusted({ $gt: 0.009 }),
    })
      .select(
        "SalesInvoice SalesFlowRef RemainingAmount RecivedAmount TotalAmount SalesInvoiceDate Store Client PostStatus",
      )
      .sort({ SalesInvoiceDate: -1, createdAt: -1 })
      .limit(500)
      .lean();
  }

  /** Posted open invoices for the clients on a receipt / JV picker. */
  async findOpenByClients(clientIds = []) {
    const clients = idIn(clientIds);
    if (!clients) return [];
    return await SalesInvoice.find({
      Client: clients,
      PostStatus: true,
      RemainingAmount: mongoose.trusted({ $gt: 0.009 }),
    })
      .select(
        "SalesInvoice SalesFlowRef RemainingAmount RecivedAmount TotalAmount SalesInvoiceDate Store Client PostStatus",
      )
      .sort({ SalesInvoiceDate: -1, createdAt: -1 })
      .lean();
  }

  /**
   * Lightweight remaining rows for Realize Payment (by invoice # / SalesFlowRef).
   */
  async findRemainingByRefs(refs = []) {
    const list = [
      ...new Set(
        (Array.isArray(refs) ? refs : [])
          .map((ref) => String(ref ?? "").trim())
          .filter(Boolean),
      ),
    ];
    if (!list.length) return [];

    const inFilter = mongoose.trusted({ $in: list });
    return await SalesInvoice.find({
      $or: [{ SalesInvoice: inFilter }, { SalesFlowRef: inFilter }],
    })
      .select(
        "SalesInvoice SalesFlowRef RemainingAmount RecivedAmount TotalAmount SalesInvoiceDate Store Client PostStatus PaymentDetail",
      )
      .populate("Client", "code CutomerName ShopOwner")
      .populate("Store", "code StoreName")
      .lean();
  }

  /**
   * Thin rows for Post / Unpost / Remarks pickers.
   * status: "draft" | "posted" | "all"
   */
  async findOptions(status = "all", { search, limit } = {}) {
    const filter =
      status === "draft"
        ? { PostStatus: false }
        : status === "posted"
          ? { PostStatus: true }
          : {};

    const text = String(search ?? "").trim();
    const max = Number(limit) || 0;
    if (!text && !max) {
      return await SalesInvoice.find(filter)
        .select("SalesInvoice SalesFlowRef PostStatus Remarks")
        .sort({ SalesInvoice: 1 })
        .lean();
    }

    if (text) {
      const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = mongoose.trusted({
        $regex: escaped,
        $options: "i",
      });
      filter.$or = [{ SalesInvoice: regex }, { SalesFlowRef: regex }];
    }
    const query = SalesInvoice.find(filter)
      .select("SalesInvoice SalesFlowRef PostStatus Remarks")
      .collation(numericCollation)
      .sort({ SalesInvoice: 1 });
    if (max) query.limit(max);
    return await query.lean();
  }

  /** First and last invoice number, plus count, for one post status. */
  async findRangeBounds(status = "posted") {
    const filter =
      status === "posted"
        ? { PostStatus: true }
        : { PostStatus: mongoose.trusted({ $ne: true }) };
    const edge = (direction) =>
      SalesInvoice.findOne(filter)
        .select("SalesInvoice")
        .collation(numericCollation)
        .sort({ SalesInvoice: direction })
        .lean();
    const [first, last, count] = await Promise.all([
      edge(1),
      edge(-1),
      SalesInvoice.countDocuments(filter),
    ]);
    return {
      from: first?.SalesInvoice || "",
      to: last?.SalesInvoice || "",
      count,
    };
  }

  /** Draft or posted ids between two invoice numbers, in numeric invoice order. */
  async findIdsInRange(from, to, status = "draft") {
    const [low, high] = [String(from), String(to)].sort((left, right) =>
      left.localeCompare(right, undefined, { numeric: true }),
    );
    return await SalesInvoice.find({
      PostStatus:
        status === "posted" ? true : mongoose.trusted({ $ne: true }),
      SalesInvoice: mongoose.trusted({ $gte: low, $lte: high }),
    })
      .select("_id SalesInvoice")
      .collation(numericCollation)
      .sort({ SalesInvoice: 1 })
      .lean();
  }

  /** First write of a post txn: only one concurrent txn can flip draft → posted. */
  async claimForPost(_id, session) {
    const result = await SalesInvoice.updateOne(
      { _id, PostStatus: false },
      { $set: { PostStatus: true } },
      { session },
    );
    return result.matchedCount > 0;
  }

  async claimForUnpost(_id, session) {
    const result = await SalesInvoice.updateOne(
      { _id, PostStatus: true },
      { $set: { PostStatus: false } },
      { session },
    );
    return result.matchedCount > 0;
  }

  async findNumbersByIds(ids) {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return [];
    return await SalesInvoice.find({ _id: idFilter })
      .select("SalesInvoice SalesFlowRef")
      .lean();
  }

  async findBySalesFlowRefs(refs) {
    const unique = [
      ...new Set(
        (Array.isArray(refs) ? refs : [])
          .map((ref) => String(ref || "").trim())
          .filter(Boolean),
      ),
    ];
    if (!unique.length) return [];
    return await SalesInvoice.find({ SalesFlowRef: { $in: unique } })
      .select("_id SalesFlowRef")
      .lean();
  }

  async findProductsByIds(ids) {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return [];
    return await Sku.find({
      _id: idFilter,
      ...notDeleted,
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
}
