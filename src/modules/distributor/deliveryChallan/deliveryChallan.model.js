import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";
import { emptyToUndefined } from "../../../utils/value.js";

const { Schema } = mongoose;

const DCItemSchema = new Schema(
  {
    id: { type: Number },
    product: {
      type: Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    box: { type: Number, default: 0 },
    BOX: { type: Number, default: 0 },
    Gst: { type: Number, default: 0 },
    inclGstAmnt: { type: Number, default: 0 },
    netAmunt: { type: Number, default: 0 },
    perBoxAmount: { type: Number, default: 0 },
    PerBoxValueGrs: { type: Number, default: 0 },
    unit: { type: Number, default: 0 },
    carton: { type: Number, default: 0 },
    GrossAmount: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    Rate: { type: Number, default: 0 },
    ValueAfterDiscout: { type: Number, default: 0 },
    Remaining: { type: Number, default: 0 },
    RetailValue: { type: Number, default: 0 },
    ValuewithGst: { type: Number, default: 0 },
    netAmuntWithAdvnaceTax: { type: Number, default: 0 },
    totalBox: { type: Number, default: 0 },
    Order: { type: String, trim: true, default: "" },
    DeliveredBox: { type: Number, default: 0 },
    ReamingBox: { type: Number, default: 0 },
    OriginalRemainingBox: { type: Number, default: 0 },
  },
  { _id: false },
);

const OrderDCSchema = new Schema(
  {
    DCCode: { type: String, unique: true, required: true, trim: true },
    DCData: {
      type: [DCItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one DC line is required",
      ],
    },
    Distrbutor: {
      type: Schema.Types.ObjectId,
      ref: REFS.distributor,
      required: true,
    },
    DCDate: { type: String, required: true, trim: true },
    PostStatus: {
      type: String,
      required: true,
      trim: true,
      enum: ["Pending", "Delivered", "Invoiced", "Cancelled"],
      default: "Pending",
    },
    Location: {
      type: Schema.Types.ObjectId,
      ref: REFS.location,
      required: true,
    },
    Store: {
      type: Schema.Types.ObjectId,
      ref: REFS.store,
      required: true,
    },
    Invoice: { type: String, trim: true, default: "" },
    Transporter: {
      type: Schema.Types.ObjectId,
      ref: REFS.transporter,
      set: emptyToUndefined,
    },
    BiltyAmount: { type: String, trim: true, default: "" },
    BiltyNumber: { type: String, trim: true, default: "" },
    Biltytype: { type: String, trim: true, default: "" },
    Status: { type: String, trim: true, default: "" },
    DCsend: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "orderdcs" },
);

OrderDCSchema.index({ DCCode: -1 });

export const OrderDc = mongoose.model(REFS.orderDc, OrderDCSchema);
export default OrderDc;
