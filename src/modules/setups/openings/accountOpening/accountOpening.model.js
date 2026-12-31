import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const accountLineSchema = new mongoose.Schema(
  {
    id: { type: mongoose.Schema.Types.Mixed, required: true },
    Account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.chartOfAccount,
      required: true,
    },
    Debit: { type: Number, default: 0 },
    Credit: { type: Number, default: 0 },
    store: { type: mongoose.Schema.Types.ObjectId, ref: REFS.store },
    /** Site / branch location id (from store; Head Office → Site). */
    Location: { type: mongoose.Schema.Types.ObjectId, ref: REFS.location },
  },
  { _id: false, id: false, strict: false },
);

const accountOpeningSchema = new mongoose.Schema(
  {
    DateStart: { type: String, required: true, trim: true },
    DateEnd: { type: String, required: true, trim: true },
    AccountsData: { type: [accountLineSchema], default: [] },
    Status: { type: String, required: true, enum: ["Open", "false", "closed"] },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "account-openings" },
);

accountOpeningSchema.index({ DateStart: 1, DateEnd: 1 });

export const AccountOpening = mongoose.model(
  "Account-Opening",
  accountOpeningSchema,
);
