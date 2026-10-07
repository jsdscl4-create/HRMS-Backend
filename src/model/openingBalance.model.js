import mongoose from "mongoose";
import { REFS } from "./user.model.js";

const openingBalanceSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    type: { type: String, enum: ["EBF", "LOAN", "BAD_DEBT"], required: true },
    yearFrom: { type: Number, required: true },
    yearTo: { type: Number, required: true },
    amount: { type: Number, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);
export const OpeningBalance = mongoose.model(
  "OpeningBalance",
  openingBalanceSchema,
);
