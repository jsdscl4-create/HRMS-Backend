import mongoose from "mongoose";
import { REFS } from "./user.model.js";

const stockSchema = new mongoose.Schema(
  {
    ProductName: { type: String, required: true, trim: true },
    Product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    TotalQuantity: { type: Number, required: true, default: 0 },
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
    AvgRate: { type: Number, required: true, default: 0 },
    Amount: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);

// one stock doc per product + store + location (needed for upsert)
stockSchema.index({ Product: 1, Store: 1, Location: 1 }, { unique: true });

const StockModal = mongoose.model(REFS.totalProduct, stockSchema);
export default StockModal;
