import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const purchaseReturnItemSchema = new mongoose.Schema(
  {
    id: { type: Number },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    box: { type: Number, default: 0 },
    carton: { type: Number, default: 0 },
    unit: { type: Number, default: 0 },
    totalBox: { type: Number, default: 0 },
    Condition: { type: String, trim: true },
    rate: { type: Number, default: 0 },
    Gst: { type: Number, default: 0 },
    inclGstAmnt: { type: Number, default: 0 },
    netAmunt: { type: Number, default: 0 },
    PerBoxValueGrs: { type: Number, default: 0 },
    perBoxAmount: { type: Number, default: 0 },
    GrossAmount: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    AfterTaxdiscount: { type: Number, default: 0 },
    ValueAfterDiscout: { type: Number, default: 0 },
    ValuewithGst: { type: Number, default: 0 },
    AdvanceTax: { type: Number, default: 0 },
    NetAmountWintAdvanceTax: { type: Number, default: 0 },
    RetailValue: { type: Number, default: 0 },
  },
  { _id: false },
);

const purchaseReturnSchema = new mongoose.Schema(
  {
    // vendor ke andar sequence: 01, 02 ...
    returnCode: { type: String, required: true, trim: true },
    // vendor.code + returnCode  e.g. 0201
    PurchaseReturn: { type: String, required: true, unique: true, trim: true },
    PurchaseReturnData: {
      type: [purchaseReturnItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one product is required",
      ],
    },
    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.purchaseInvoice,
    },
    Vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.vendor,
      required: true,
    },
    VendorCode: { type: String, trim: true },
    PurchaseReturnDate: { type: String, required: true, trim: true },
    SalesFlowRef: { type: String, required: true, unique: true, trim: true },
    PostStatus: { type: Boolean, required: true, default: false },
    VoucherRef: { type: String, trim: true, unique: true, sparse: true },
    Store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.store,
      required: true,
    },
    Location: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.location,
      required: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "purchasereturns" },
);

purchaseReturnSchema.index({ Vendor: 1, returnCode: 1 }, { unique: true });

export const PurchaseReturn = mongoose.model(
  REFS.purchaseReturn,
  purchaseReturnSchema,
);

export default PurchaseReturn;
