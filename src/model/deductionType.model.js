import mongoose from "mongoose";
import { REFS } from "./user.model.js";
const deductionTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true }, // Provident Fund
    defaultAmount: { type: Number, default: 0, min: 0 },
    type: { type: String, enum: ["fixed", "percentage"], default: "fixed" },
    active: { type: Boolean, default: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);
export const DeductionType = mongoose.model(
  "DeductionType",
  deductionTypeSchema,
);
