import mongoose from "mongoose";
import StockModal from "../../../model/stock.model.js";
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

  async findVendorById(_id) {
    return await Vendor.findOne({ _id, softDelete: false })
      .select("code VendorName")
      .lean();
  }

  async findPurchaseInvoiceById(_id) {
    return await PurchaseInvoice.findById(_id)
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

  async findDetailedById(_id) {
    return await withDetails(PurchaseReturn.findById(_id)).lean();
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
}
