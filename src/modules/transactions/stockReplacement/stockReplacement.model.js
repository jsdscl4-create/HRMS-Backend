import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const ReplacementItemSchema = new mongoose.Schema(
  {
    id: { type: Number },
    productFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    productTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    boxFrom: { type: Number, default: 0 },
    cartonFrom: { type: Number, default: 0 },
    unitFrom: { type: Number, default: 0 },
    fromValue: { type: Number, default: 0 },
    totalBoxesFrom: { type: Number, default: 0 },

    boxTo: { type: Number, default: 0 },
    cartonTo: { type: Number, default: 0 },
    unitTo: { type: Number, default: 0 },
    ToValue: { type: Number, default: 0 },
    totalBoxesTo: { type: Number, default: 0 },

    Reason: { type: String, default: "" },
  },
  { _id: false },
);

const StockReplacementSchema = new mongoose.Schema(
  {
    ReplacementDate: {
      type: String,
      required: true,
    },
    ReplacementNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    StockNo: {
      type: String,
      default: "",
    },
    Customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.customer,
      required: true,
    },
    SalesFlowRef: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    ReplacementData: {
      type: [ReplacementItemSchema],
      required: true,
    },
    PostStatus: {
      type: Boolean,
      default: false,
    },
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
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.user,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.user,
    },
  },
  { timestamps: true },
);

export const StockReplacement = mongoose.model(
  REFS.stockReplacement,
  StockReplacementSchema,
);
export default StockReplacement;
