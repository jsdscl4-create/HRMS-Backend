import mongoose from "mongoose";
import { REFS } from "./user.model.js";
const allowanceTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    type: { type: String, enum: ["fixed", "percentage"], default: "fixed" },
    active: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);
export const AllowanceType = mongoose.model(
  "AllowanceType",
  allowanceTypeSchema,
);
