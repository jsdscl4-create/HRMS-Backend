import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const { Schema } = mongoose;

const OrderItemSchema = new Schema(
  {
    id: Number,
    product: {
      type: Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    box: Number,
    BOX: Number,
    Gst: Number,
    inclGstAmnt: Number,
    netAmunt: Number,
    perBoxAmount: Number,
    PerBoxValueGrs: Number,
    unit: Number,
    carton: Number,
    GrossAmount: Number,
    discount: Number,
    Rate: Number,
    ValueAfterDiscout: Number,
    Remaining: Number,
    RetailValue: Number,
    ValuewithGst: Number,
    netAmuntWithAdvnaceTax: Number,
    totalBox: Number,
  },
  { _id: false },
);

const DistributorSaleOrderSchema = new Schema(
  {
    OrderCode: { type: String, unique: true, trim: true },
    OrderData: {
      type: [OrderItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one order line is required",
      ],
    },
    latitude: { type: String, trim: true },
    longitude: { type: String, trim: true },
    location: {
      latitude: { type: String, trim: true },
      longitude: { type: String, trim: true },
      accuracy: { type: Schema.Types.Mixed },
      capturedAt: { type: String, trim: true },
    },
    Visit: { type: Schema.Types.Mixed, default: false },
    orderThroughPhone: { type: Schema.Types.Mixed, default: false },
    Images: [
      {
        filename: { type: String, trim: true },
        type: { type: String, trim: true },
        uri: { type: String, trim: true },
      },
    ],
    Address: { type: String, trim: true, default: "" },
    AddressExtracted: { type: String, trim: true, default: "" },
    OrderBookerId: { type: Schema.Types.Mixed },
    DistrbutorName: { type: String, trim: true },
    SaleOrderDate: { type: String, trim: true },
    Distrbutor: {
      type: Schema.Types.ObjectId,
      ref: REFS.distributor,
      required: true,
    },
    OrderDate: { type: String, required: true, trim: true },
    PostStatus: {
      type: String,
      required: true,
      trim: true,
      enum: [
        "Accepted",
        "Process",
        "Partial Delivered",
        "Partially Delivered",
        "Cancelled",
        "Delivered",
        "Off",
        "off",
      ],
      default: "Accepted",
    },
    TotalAmount: { type: Number, default: 0 },
    Remarks: { type: String, trim: true },
    CleareDetail: { type: String, trim: true, default: "" },
    FromSNd: { type: String, trim: true },
    type: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "distributorsaleorders", strict: false },
);

export const DistributorSaleOrder = mongoose.model(
  REFS.distributorSaleOrder,
  DistributorSaleOrderSchema,
);

export default DistributorSaleOrder;
