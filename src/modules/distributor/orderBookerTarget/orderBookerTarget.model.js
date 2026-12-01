import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const OrderBookerTargetSchema = new mongoose.Schema(
  {
    Code: { type: String, required: true, trim: true },
    Month: { type: String, required: true, trim: true },
    Remarks: { type: String, default: "" },
    OrderBooker: { type: String, required: true, trim: true },
    TargetData: { type: Array, required: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.user,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.user,
    },
  },
  { timestamps: true, collection: "targets" },
);

OrderBookerTargetSchema.index({ OrderBooker: 1, Month: 1 });
OrderBookerTargetSchema.index({ Code: 1 });

export const OrderBookerTarget = mongoose.model(
  REFS.orderBookerTarget,
  OrderBookerTargetSchema,
);
