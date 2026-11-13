import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const purchaseItemSchema = new mongoose.Schema(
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
    Gst: { type: Number, default: 0 },
    inclGstAmnt: { type: Number, default: 0 },
    netAmunt: { type: Number, default: 0 },
    perBoxAmount: { type: Number, default: 0 },
    PerBoxValueGrs: { type: Number, default: 0 },
    GrossAmount: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    AfterTaxdiscount: { type: Number, default: 0 },
    RetailValue: { type: Number, default: 0 },
    ValueAfterDiscout: { type: Number, default: 0 },
    ValuewithGst: { type: Number, default: 0 },
    netAmuntWithAdvnaceTax: { type: Number, default: 0 },
  },
  { _id: false },
);

const purchaseInvoiceSchema = new mongoose.Schema(
  {
    // vendor ke andar sequence: 01, 02 ...
    invoiceCode: { type: String, required: true, trim: true },
    // vendor.code + invoiceCode  e.g. 0201
    PurchaseInvoice: { type: String, required: true, unique: true, trim: true },
    PurchaseData: {
      type: [purchaseItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one product is required",
      ],
    },
    Vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.vendor,
      required: true,
    },
    PurchaseInvoiceDate: { type: String, required: true, trim: true },
    SalesFlowRef: { type: String, required: true, unique: true, trim: true },
    PostStatus: { type: Boolean, required: true, default: false },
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
    TotalAmount: { type: Number, default: 0 },
    // unique sirf jab string maujood ho; null/missing par duplicate nahi
    VoucherRef: { type: String, trim: true },
    AdvanceTax: { type: String, trim: true },
    Discount: { type: String, trim: true },
    Type: {
      type: String,
      required: true,
      enum: ["RC", "Invoice"],
      trim: true,
    },
    // Type RC par validation me required; Invoice bina RCNumber chalega
    RCNumber: { type: String, trim: true },
    GST: { type: String, trim: true },
    InvoiceRef: { type: String, trim: true, unique: true, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "purchaseinvoices" },
);

purchaseInvoiceSchema.index({ Vendor: 1, invoiceCode: 1 }, { unique: true });
purchaseInvoiceSchema.index({ PurchaseInvoiceDate: 1, Vendor: 1, Store: 1 });
// average rate (Sales Dump With Cost): posted purchases of a store up to a date
purchaseInvoiceSchema.index({ PostStatus: 1, Store: 1, PurchaseInvoiceDate: 1 });

// purane unique+sparse indexes null ko bhi unique samajhte the; partial string-only rakho
purchaseInvoiceSchema.index(
  { VoucherRef: 1 },
  {
    unique: true,
    partialFilterExpression: { VoucherRef: { $type: "string" } },
  },
);
purchaseInvoiceSchema.index(
  { RCNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { RCNumber: { $type: "string" } },
  },
);

export const PurchaseInvoice = mongoose.model(
  "PurchaseInvoice",
  purchaseInvoiceSchema,
);
