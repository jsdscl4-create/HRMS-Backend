import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const ImageSchema = new mongoose.Schema(
  {
    filename: { type: String, default: "" },
    type: { type: String, default: "" },
    uri: { type: String, default: "" },
  },
  { _id: false },
);

const PhysicalVsSystemStockSchema = new mongoose.Schema(
  {
    DocumentNumber: { type: String, required: true, trim: true },
    DocumentDate: { type: String, required: true },
    FyStart: { type: String, default: "" },
    Location: { type: String, required: true },
    Store: { type: [String], default: [] },
    Remarks: { type: String, default: "" },
    StockData: { type: Array, required: true },
    Images: { type: [ImageSchema], default: [] },
    CreatedBy: { type: String, default: "" },
    PostStatus: { type: Boolean, default: false },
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

PhysicalVsSystemStockSchema.index({ DocumentNumber: 1 });
PhysicalVsSystemStockSchema.index({ DocumentDate: 1 }, { unique: true });

export const PhysicalVsSystemStock = mongoose.model(
  REFS.physicalVsSystemStock,
  PhysicalVsSystemStockSchema,
);
