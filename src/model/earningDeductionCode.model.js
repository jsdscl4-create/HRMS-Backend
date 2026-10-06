import mongoose from "mongoose";
import { REFS } from "./user.model.js";

const earningDeductionCodeSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ["earning", "deduction"], required: true },
    active: { type: Boolean, default: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);
export const EarningDeductionCode = mongoose.model(
  "EarningDeductionCode",
  earningDeductionCodeSchema,
);
