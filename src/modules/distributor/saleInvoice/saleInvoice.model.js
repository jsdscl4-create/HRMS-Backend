import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const { Schema } = mongoose;
const num = { type: Number, default: 0 };

const InvoiceItemSchema = new Schema(
  {
    id: { type: Number },
    product: {
      type: Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    Store: { type: Schema.Types.ObjectId, ref: REFS.store },
    Order: { type: String, trim: true, default: "" },

    box: num,
    BOX: num,
    totalBox: num,
    DeliveredBox: num,
    ReamingBox: num,
    OriginalRemainingBox: num,
    unit: num,
    carton: num,
    Remaining: num,

    Rate: num,
    Amount: num,
    perBoxAmount: num,
    PerBoxValueGrs: num,
    GrossAmount: num,
    discount: num,
    ValueAfterDiscout: num,
    RetailValue: num,

    Gst: num,
    inclGstAmnt: num,
    ValuewithGst: num,
    netAmunt: num,
    netAmuntWithAdvnaceTax: num,

    SpecialTO: num,
    specialdiscount: num,
    ClaimableSpecialTO: num,
    UnClaimableSpecialTO: num,
    IsSchemeRS: { type: Boolean, default: false },
    isSchemeBox: { type: Boolean, default: false },
    schemeBox: num,
    onBox: num,
    Scheme: num,
    FreeBox: num,
    netAmount: num,
  },
  { _id: false, strict: false },
);

const DistrbutorInvoiceSchema = new Schema(
  {
    DitributorInvoiceCode: {
      type: String,
      unique: true,
      required: true,
      trim: true,
    },
    InvoiceData: {
      type: [InvoiceItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one invoice line is required",
      ],
    },
    Distrbutor: {
      type: Schema.Types.ObjectId,
      ref: REFS.distributor,
      required: true,
    },
    Store: {
      type: Schema.Types.ObjectId,
      ref: REFS.store,
      required: true,
    },
    Location: {
      type: Schema.Types.ObjectId,
      ref: REFS.location,
    },
    InvoiceDate: { type: String, required: true, trim: true },
    PostStatus: {
      type: String,
      required: true,
      trim: true,
      enum: ["Posted", "Unposted"],
      default: "Posted",
    },
    DcNumber: { type: String, unique: true, required: true, trim: true },
    Advance: { type: Number, default: 0 },
    AdvancePay: { type: String, default: "No", trim: true },
    Remaining: {
      type: Number,
      default: 0,
      min: [0, "Remaining amount cannot be negative"],
    },
    RecivedAmount: {
      type: Number,
      default: 0,
      min: [0, "Received amount cannot be negative"],
    },
    TotalAmount: {
      type: Number,
      default: 0,
      min: [0, "Total amount cannot be negative"],
    },
    AddAmount: { type: String, trim: true, default: "" },
    LessAmount: { type: String, trim: true, default: "" },
    LessAdvanceDis: { type: String, trim: true, default: "" },
    PerDiscount: { type: String, trim: true, default: "" },
    VoucherRef: { type: String, trim: true, unique: true, sparse: true },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "distrbutorinvoices" },
);

DistrbutorInvoiceSchema.index({ Distrbutor: 1, PostStatus: 1, Remaining: 1 });
DistrbutorInvoiceSchema.index({ Store: 1, InvoiceDate: 1 });
DistrbutorInvoiceSchema.index({ PostStatus: 1, Store: 1, InvoiceDate: 1 });

export const DistrbutorInvoice = mongoose.model(
  REFS.distributorInvoice,
  DistrbutorInvoiceSchema,
);

export default DistrbutorInvoice;
