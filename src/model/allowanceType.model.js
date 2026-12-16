import mongoose from "mongoose";
import { REFS } from "./user.model.js";
const allowanceTypeSchema = new mongoose.Schema(
  {
    // server pad3 (001, 002 ...). sparse: old rows created before codes existed
    code: { type: String, unique: true, sparse: true, trim: true },
    name: { type: String, required: true, unique: true, trim: true },
    defaultAmount: { type: Number, default: 0, min: 0 },
    type: {
      type: String,
      enum: ["per_month", "per_day"],
      default: "per_month",
    },
    description: { type: String, trim: true, default: "" },
    taxApplicable: { type: Boolean, default: false },
    active: { type: Boolean, default: true, index: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);
export const AllowanceType = mongoose.model(
  "AllowanceType",
  allowanceTypeSchema,
);
