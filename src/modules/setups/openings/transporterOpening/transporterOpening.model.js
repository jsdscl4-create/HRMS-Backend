import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

/**
 * Legacy collection "Transporter-Opening" (JS-ERP TransportesOpeningModal).
 * TransporterData may be an array or a plain object of line entries.
 */
const transporterOpeningSchema = new mongoose.Schema(
  {
    DateStart: { type: String, required: true, trim: true },
    DateEnd: { type: String, required: true, trim: true },
    TransporterData: { type: mongoose.Schema.Types.Mixed, default: [] },
    Status: { type: String, trim: true, default: "" },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "transporter-openings", strict: false },
);

export const TransporterOpening = mongoose.model(
  "Transporter-Opening",
  transporterOpeningSchema,
);
