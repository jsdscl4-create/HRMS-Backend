import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const { Schema } = mongoose;

const money = { type: Number, default: 0 };

const salesItemSchema = new Schema(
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
    carton: { type: Number, default: 0, min: 0 },
    TotalValueExclGst: money,
    Gst: money,
    GrossAmntinclGst: money,
    AdvanceTax: money,
    diBspass: money,
    RToffer: money,
    WToffer: money,
    RpDrive: money,
    WHOLESALEDEAL: money,
    RTWholeSale: money,
    SubDisTPromotion: money,
    TradeOffer: money,
    HOTZONEDRIVE: money,
    SPECIALDISCOUNT: money,
    ValueAfterDis: money,
    netAmunt: money,
  },
  { _id: false },
);

const salesInvoiceSchema = new Schema(
  {
    SalesInvoice: { type: String, required: true, unique: true, trim: true },
    SalesFlowRef: { type: String, required: true, unique: true, trim: true },
    SalesInvoiceDate: { type: String, required: true, trim: true },
    Client: {
      type: Schema.Types.ObjectId,
      ref: REFS.customer,
      required: true,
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
    SalesData: {
      type: [salesItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one product is required",
      ],
    },
    PostStatus: { type: Boolean, required: true, default: false },
    // false = draft (stock on Post). Legacy docs without this field already held stock at create.
    StockDeducted: { type: Boolean, default: false },
    VoucherRef: { type: String, trim: true, unique: true, sparse: true },
    TotalAmount: {
      type: Number,
      default: 0,
      min: [0, "Total amount cannot be negative"],
    },
    RecivedAmount: {
      type: Number,
      default: 0,
      min: [0, "Received amount cannot be negative"],
    },
    RemainingAmount: {
      type: Number,
      default: 0,
      min: [0, "Remaining amount cannot be negative"],
    },
    PaymentDetail: { type: Array, default: [] },
    TTS: { type: Number, default: 0 },
    Shortage: { type: Number, default: 0 },
    Remarks: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "salesinvoices" },
);

salesInvoiceSchema.index({ PostStatus: 1, Store: 1, SalesInvoiceDate: 1 });
salesInvoiceSchema.index({ Client: 1, SalesInvoiceDate: 1 });

export const SalesInvoice = mongoose.model(
  REFS.salesInvoice,
  salesInvoiceSchema,
);

export default SalesInvoice;
