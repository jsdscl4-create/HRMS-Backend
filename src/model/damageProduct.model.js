import mongoose from "mongoose";
import { REFS } from "./user.model.js";

const DamageProductSchema = new mongoose.Schema(
  {
    // legacy field name: stores product ObjectId (SKU)
    ProductName: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    TotalQuantity: {
      type: Number,
      required: true,
      default: 0,
    },
    Location: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.location,
      required: true,
    },
    Store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.store,
      required: true,
    },
    AvgRate: {
      type: Number,
      required: true,
      default: 0,
    },
    Amount: {
      type: Number,
      required: true,
      default: 0,
    },
  },
  { timestamps: true },
);

DamageProductSchema.index(
  { ProductName: 1, Store: 1, Location: 1 },
  { unique: true },
);

export const DamageProduct = mongoose.model(
  REFS.damageProduct,
  DamageProductSchema,
);
export default DamageProduct;
