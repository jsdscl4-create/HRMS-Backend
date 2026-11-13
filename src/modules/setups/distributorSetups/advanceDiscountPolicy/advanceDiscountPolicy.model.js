import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const advanceDiscountPolicySchema = new mongoose.Schema(
  {
    value: {
      type: Number,
      required: true,
      unique: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    Status: {
      type: String,
      trim: true,
      default: "Active",
    },
  },
  {
    timestamps: true,
    collection: "advanceDiscountPolicy",
  },
);

export const AdvanceDiscountPolicy = mongoose.model(
  REFS.advanceDiscountPolicy,
  advanceDiscountPolicySchema,
);
