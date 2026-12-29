import mongoose from "mongoose";
import { notDeleted } from "../../../utils/notDeleted.js";
import {
  objectIdIn,
  refIdMatch,
  toObjectId,
  toObjectIds,
} from "../../../utils/objectId.js";
import StockModal from "../../../model/stock.model.js";
import DamageProduct from "../../../model/damageProduct.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { Vendor } from "../../setups/productSetup/vendor/vendor.model.js";
import { PurchaseInvoice } from "../purchaseInovice/purchaseInvoice.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { PurchaseReturn } from "./purchaseReturn.model.js";

const withDetails = (query) =>
  query
    .populate("Vendor", "code VendorName ShortCode")
    .populate("Store", "code StoreName")
    .populate("Location", "code LocationName")
    .populate("purchase", "PurchaseInvoice PurchaseInvoiceDate PostStatus")
    .populate(
      "PurchaseReturnData.product",
      "code ProductName mastercode BoxinCarton PcsinBox TPPurchase OpeningRate SaleTaxPercent SaleTaxBy RetailPrice",
    )
    .populate("createdBy", "firstname lastname username");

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
    return await Vendor.findOne({ _id, ...notDeleted })
      .select("code VendorName")
      .lean();
  }

  async findVendorsByIds(ids) {
    return await Vendor.find({
      _id: objectIdIn(ids) ?? undefined,
      ...notDeleted,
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
      _id: objectIdIn(ids) ?? undefined,
    })
      .select("PurchaseInvoice Vendor Store Location PostStatus")
      .lean();
  }

  async findLastReturnCode(vendorId, session) {
    const vendor = refIdMatch(vendorId);
    if (!vendor) return null;
    return findMaxNumericCode(PurchaseReturn, "returnCode", {
      filter: { Vendor: vendor },
      session,
    });
  }

  async findById(_id, session) {
    return await PurchaseReturn.findById(_id).session(session ?? null);
  }

  async findByIds(ids) {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return [];

    return await PurchaseReturn.find({
      _id: idFilter,
    });
  }

  async updateById(_id, data, session) {
    return await PurchaseReturn.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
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

  async findByPurchaseReturnNumber(returnNumber) {
    const number = String(returnNumber ?? "").trim();
    if (!number) return null;
    return await PurchaseReturn.findOne({ PurchaseReturn: number }).lean();
  }

  async findDetailedByIds(ids) {
    return await withDetails(
      PurchaseReturn.find({
        _id: objectIdIn(ids) ?? undefined,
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
      _id: objectIdIn(ids) ?? undefined,
      ...notDeleted,
    })
      .select(
        "ProductName TPPurchase OpeningRate BoxinCarton PcsinBox SaleTaxPercent SaleTaxBy RetailPrice",
      )
      .lean();
  }

  async findStock(filter, session) {
    return findStockByProductOrName(StockModal, filter, session);
  }

  async updateStockById(_id, data, session) {
    return await StockModal.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      session,
    });
  }

  async createStock(data, session) {
    const [created] = await StockModal.create([data], { session });
    return created;
  }

  async findDamage(filter, session) {
    return await DamageProduct.findOne(filter).session(session ?? null);
  }

  async createDamage(data, session) {
    const [created] = await DamageProduct.create([data], { session });
    return created;
  }

  async updateDamageById(_id, data, session) {
    return await DamageProduct.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      session,
    });
  }

  async deleteDamageById(_id, session) {
    return await DamageProduct.findByIdAndDelete(_id, { session });
  }

  async deleteById(_id, session) {
    return await PurchaseReturn.findByIdAndDelete(_id).session(session ?? null);
  }

  async findVoucherByNumber(VoucherNumber) {
    return await Voucher.findOne({ VoucherNumber })
      .populate("VoucharData.Account", "AccountCode AccountName Stage Type")
      .populate("VoucharData.store", "code StoreName")
      .populate("createdBy", "firstname lastname username")
      .lean();
  }
}
