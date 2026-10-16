import mongoose from "mongoose";
import StockModal from "../../../model/stock.model.js";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { Vendor } from "../../setups/productSetup/vendor/vendor.model.js";
import { PurchaseInvoice } from "../purchaseInovice/purchaseInvoice.model.js";
import { PurchaseReturn } from "./purchaseReturn.model.js";

const withDetails = (query) =>
  query
    .populate("Vendor", "code VendorName ShortCode")
    .populate("Store", "code StoreName")
    .populate("Location", "code LocationName")
    .populate("purchase", "PurchaseInvoice PurchaseInvoiceDate PostStatus")
    .populate(
      "PurchaseReturnData.product",
      "code ProductName mastercode BoxinCarton PcsinBox TPPurchase OpeningRate",
    )
    .populate("createdBy", "firstname");

export class PurchaseReturnRepository {
  async create(data, userId, session) {
    const [created] = await PurchaseReturn.create(
      [{ ...data, createdBy: userId }],
      { session },
    );
    return created;
  }

  async createMany(docs, session) {
    return await PurchaseReturn.create(docs, { session, ordered: true });
  }

  async findVendorById(_id) {
    return await Vendor.findOne({ _id, softDelete: false })
      .select("code VendorName")
      .lean();
  }

  async findVendorsByIds(ids) {
    return await Vendor.find({
      _id: mongoose.trusted({ $in: ids }),
      softDelete: false,
    })
      .select("code VendorName")
      .lean();
  }

  async findPurchaseInvoiceById(_id) {
    return await PurchaseInvoice.findById(_id)
      .select("PurchaseInvoice Vendor Store Location PostStatus")
      .lean();
  }

  async findPurchaseInvoicesByIds(ids) {
    return await PurchaseInvoice.find({
      _id: mongoose.trusted({ $in: ids }),
    })
      .select("PurchaseInvoice Vendor Store Location PostStatus")
      .lean();
  }

  async findLastReturnCode(vendorId, session) {
    const last = await PurchaseReturn.findOne(
      { Vendor: vendorId },
      { returnCode: 1 },
    )
      .sort({ _id: -1 })
      .session(session ?? null)
      .lean();
    return last?.returnCode;
  }

  async findById(_id, session) {
    return await PurchaseReturn.findById(_id).session(session ?? null);
  }

  async findByIds(ids) {
    return await PurchaseReturn.find({
      _id: mongoose.trusted({ $in: ids }),
    });
  }

  async updateById(_id, data, session) {
    return await PurchaseReturn.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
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

  async findDetailedById(_id) {
    return await withDetails(PurchaseReturn.findById(_id)).lean();
  }

  async findDetailedByIds(ids) {
    return await withDetails(
      PurchaseReturn.find({
        _id: mongoose.trusted({ $in: ids }),
      }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      PurchaseReturn.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  async findProductsByIds(ids) {
    return await Sku.find({
      _id: mongoose.trusted({ $in: ids }),
      softDelete: false,
    })
      .select("ProductName TPPurchase OpeningRate BoxinCarton PcsinBox")
      .lean();
  }

  async findStock(filter, session) {
    return await StockModal.findOne(filter).session(session ?? null);
  }

  async updateStockById(_id, data, session) {
    return await StockModal.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }

  async createStock(data, session) {
    const [created] = await StockModal.create([data], { session });
    return created;
  }

  async deleteById(_id, session) {
    return await PurchaseReturn.findByIdAndDelete(_id).session(session ?? null);
  }

  async findVoucherByNumber(VoucherNumber) {
    return await Voucher.findOne({ VoucherNumber })
      .populate("VoucharData.Account", "AccountCode AccountName Stage Type")
      .populate("VoucharData.store", "code StoreName")
      .populate("createdBy", "firstname")
      .lean();
  }
}
