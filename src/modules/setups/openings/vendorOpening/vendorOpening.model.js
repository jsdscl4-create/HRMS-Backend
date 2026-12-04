import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const vendorLineSchema = new mongoose.Schema(
  {
    id: { type: mongoose.Schema.Types.Mixed, required: true },
    Vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.vendor,
      required: true,
    },
    Store: { type: mongoose.Schema.Types.ObjectId, ref: REFS.store },
    Location: { type: mongoose.Schema.Types.ObjectId, ref: REFS.location },
    Debit: { type: Number, default: 0 },
    Credit: { type: Number, default: 0 },
  },
  { _id: false, id: false, strict: false },
);

const vendorOpeningSchema = new mongoose.Schema(
  {
    DateStart: { type: String, required: true, unique: true, trim: true },
    DateEnd: { type: String, required: true, unique: true, trim: true },
    VendorData: { type: [vendorLineSchema], default: [] },
    Status: { type: String, required: true, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "vendor-openings" },
);

export const VendorOpening = mongoose.model(
  "Vendor-Opening",
  vendorOpeningSchema,
);
