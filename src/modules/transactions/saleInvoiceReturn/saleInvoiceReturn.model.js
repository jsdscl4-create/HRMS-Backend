import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const { Schema } = mongoose;

const money = { type: Number, default: 0 };

const salesReturnItemSchema = new Schema(
  {
    id: Number,
    product: {
      type: Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    totalBox: { type: Number, required: true, min: 0 },
    unit: { type: Number, default: 0, min: 0 },
    box: { type: Number, default: 0, min: 0 },
    TotalValueExclGst: money,
    Gst: money,
    GrossAmntinclGst: money,
    AdvanceTax: money,
    diBspass: money,
    RToffer: money,
    WToffer: money,
    RpDrive: money,
    WHOLESALEDEAL: money,
    discount: money,
    TTS: money,
    ValueAfterDis: money,
    netAmunt: money,
  },
  { _id: false },
);

const salesInvoiceReturnSchema = new Schema(
  {
    SalesReturnNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    SalesFlowRef: { type: String, required: true, unique: true, trim: true },
    SalesInvoiceReturnDate: { type: String, required: true, trim: true },
    // Customer or Distributor id (isDistributor / ClientModel tells which collection)
    Client: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    isDistributor: {
      type: Boolean,
      default: false,
    },
    ClientModel: {
      type: String,
      enum: [REFS.customer, REFS.distributor],
      default: REFS.customer,
      trim: true,
    },
    OrderBooker: {
      type: Schema.Types.ObjectId,
      ref: REFS.productOrderBooker,
    },
    Store: {
      type: Schema.Types.ObjectId,
      ref: REFS.store,
      required: true,
    },
    Location: {
      type: Schema.Types.ObjectId,
      ref: REFS.location,
      required: true,
    },
    // Legacy docs store lines in SalesReturnData; new writes use SalesData.
    SalesReturnData: {
      type: [salesReturnItemSchema],
    },
    SalesData: {
      type: [salesReturnItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one product is required",
      ],
    },
    PostStatus: { type: Boolean, required: true, default: false },
    VoucherRef: { type: String, trim: true, unique: true, sparse: true },
    Condition: { type: String, required: true, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "salesinvoicereturns" },
);

salesInvoiceReturnSchema.index({
  PostStatus: 1,
  Store: 1,
  SalesInvoiceReturnDate: 1,
});
salesInvoiceReturnSchema.index({ Client: 1, SalesInvoiceReturnDate: 1 });

export const SalesInvoiceReturn = mongoose.model(
  REFS.salesInvoiceReturn,
  salesInvoiceReturnSchema,
);

export default SalesInvoiceReturn;
