import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const transporterSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    TransporterName: { type: String, required: true, unique: true, trim: true },
    OldCode: { type: String, required: true, trim: true },
    Accounts: { type: String, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

export const Transporter = mongoose.model(REFS.transporter, transporterSchema);
