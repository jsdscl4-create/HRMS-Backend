import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const AdjustmentItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    lessBox: { type: Number, default: 0 },
    addBox: { type: Number, default: 0 },
    lessAmount: { type: Number, default: 0 },
    addAmount: { type: Number, default: 0 },
  },
  { _id: false },
);

const StockAdjustmentSchema = new mongoose.Schema(
  {
    AdjustmentNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    AdjustmentDate: {
      type: String,
      required: true,
    },
    SalesFlowRef: {
      type: String,
      trim: true,
      default: "",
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
    AdjustmentData: {
      type: [AdjustmentItemSchema],
      required: true,
    },
    PostStatus: {
      type: Boolean,
      default: false,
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

// empty SalesFlowRef allow; non-empty unique in this collection
StockAdjustmentSchema.index(
  { SalesFlowRef: 1 },
  {
    unique: true,
    partialFilterExpression: {
      SalesFlowRef: { $type: "string", $gt: "" },
    },
  },
);

export const StockAdjustment = mongoose.model(
  REFS.stockAdjustment,
  StockAdjustmentSchema,
);
export default StockAdjustment;
