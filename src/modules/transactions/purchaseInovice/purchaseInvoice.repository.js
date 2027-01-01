import mongoose from "mongoose";
import { notDeleted } from "../../../utils/notDeleted.js";
import {
  objectIdIn,
  refIdMatch,
  toObjectId,
  toObjectIds,
} from "../../../utils/objectId.js";
import StockModal from "../../../model/stock.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { Vendor } from "../../setups/productSetup/vendor/vendor.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { attachCreatedByUser } from "../../../utils/createdByUser.js";
import { fillVoucherLinesWithSalesInvoiceStore } from "../../../utils/salesInvoiceVoucherStore.js";
import { PurchaseInvoice } from "./purchaseInvoice.model.js";

const withDetails = (query) =>
  query
    .populate("Vendor", "code VendorName ShortCode")
    .populate("Store", "code StoreName")
    .populate("Location", "code LocationName")
    .populate(
      "PurchaseData.product",
      "code ProductName mastercode BoxinCarton PcsinBox TPPurchase OpeningRate",
    )
    .populate("createdBy", "firstname lastname username");

export class PurchaseInvoiceRepository {
  async create(data, userId, session) {
    const [created] = await PurchaseInvoice.create(
      [{ ...data, createdBy: userId }],
      { session },
    );
    return created;
  }

  async findVendorById(_id) {
    return await Vendor.findOne({ _id, ...notDeleted })
      .select("code VendorName")
      .lean();
  }

  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
  }

  async findLastInvoiceCode(vendorId, session) {
    const vendor = refIdMatch(vendorId);
    if (!vendor) return null;
    // Max numeric invoiceCode for this vendor (not newest `_id`).
    return findMaxNumericCode(PurchaseInvoice, "invoiceCode", {
      filter: { Vendor: vendor },
      session,
    });
  }

  async findByRCNumber(RCNumber, excludeId) {
    const filter = { RCNumber };
    if (excludeId) {
      filter._id = mongoose.trusted({ $ne: excludeId });
    }
    return await PurchaseInvoice.findOne(filter).lean();
  }

  async findById(_id, session) {
    return await PurchaseInvoice.findById(_id).session(session ?? null);
  }

  async updateById(_id, data, session) {
    return await PurchaseInvoice.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      session,
    });
  }

  async createVoucher(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  async updateVoucherByNumber(VoucherNumber, data, session) {
    const { VoucherNumber: _ignore, ...rest } = data || {};
    return await Voucher.findOneAndUpdate(
      { VoucherNumber },
      { $set: rest },
      {
        returnDocument: 'after',
        session: session ?? null,
        runValidators: true,
      },
    );
  }

  async deleteVoucherByNumber(VoucherNumber, session) {
    return await Voucher.findOneAndDelete({ VoucherNumber }).session(
      session ?? null,
    );
  }

  async findByPurchaseInvoiceNumber(invoiceNumber) {
    const code = String(invoiceNumber ?? "").trim();
    if (!code) return null;
    return await PurchaseInvoice.findOne({ PurchaseInvoice: code }).lean();
  }

  async findDetailedById(_id) {
    return await withDetails(PurchaseInvoice.findById(_id)).lean();
  }

  async findAll() {
    return await withDetails(
      PurchaseInvoice.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  async findVoucherByNumber(VoucherNumber) {
    const doc = await Voucher.findOne({ VoucherNumber }).lean();
    if (!doc) return null;
    await fillVoucherLinesWithSalesInvoiceStore(doc);
    const populated = await Voucher.populate(doc, [
      { path: "VoucharData.Account", select: "AccountCode AccountName Stage Type" },
      {
        path: "VoucharData.store",
        select: "code StoreName Location",
        populate: { path: "Location", select: "code LocationName" },
      },
      { path: "createdBy", select: "firstname lastname username" },
    ]);
    return attachCreatedByUser(populated);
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
