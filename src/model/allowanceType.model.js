import mongoose from "mongoose";
import { REFS } from "./user.model.js";
import { number } from "zod";
const allowanceTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    type: { type: String, enum: ["fixed", "percentage"], default: "fixed" },
    active: { type: Boolean, default: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    defaultAmount: { type: Number, default: 0 },
  },
  { timestamps: true },
);
export const AllowanceType = mongoose.model(
  "AllowanceType",
  allowanceTypeSchema,
);
