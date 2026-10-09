import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const parentAccount = {
  type: mongoose.Schema.Types.ObjectId,
  ref: REFS.chartOfAccount,
};

const chartOfAccountSchema = new mongoose.Schema(
  {
    AccountCode: { type: String, required: true, unique: true, trim: true },
    AccountName: { type: String, required: true, trim: true, },
    Stage: { type: String, required: true, enum: ["1", "2", "3", "4"] },
    Stage1: parentAccount,
    Stage2: parentAccount,
    Stage3: parentAccount,
    Type: { type: String, trim: true },
    masterCode: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "chart-of-accounts" },
);

export const ChartOfAccount = mongoose.model(
  REFS.chartOfAccount,
  chartOfAccountSchema,
);
