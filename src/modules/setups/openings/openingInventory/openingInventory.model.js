import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const inventoryLineSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.product,
      required: true,
    },
    Location: { type: mongoose.Schema.Types.ObjectId, ref: REFS.location },
    Store: { type: mongoose.Schema.Types.ObjectId, ref: REFS.store },
    Type: { type: String, required: true, enum: ["Open", "false", "closed"] },
    opneingQty: { type: Number, required: true },
    opneingQtyValueExclGst: { type: Number, required: true },
    opneingQtyValueInclGst: { type: Number, required: true },
  },
  { _id: false, id: false },
);

const openingInventorySchema = new mongoose.Schema(
  {
    DateStart: { type: String, required: true, trim: true },
    DateEnd: { type: String, required: true, trim: true },
    InvoetoryData: { type: [inventoryLineSchema], default: [] },
    Status: { type: String, required: true, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "opening-inventories" },
);

openingInventorySchema.index({ DateStart: 1, DateEnd: 1 });

export const OpeningInventory = mongoose.model(
  "opening-Inventory",
  openingInventorySchema,
);
