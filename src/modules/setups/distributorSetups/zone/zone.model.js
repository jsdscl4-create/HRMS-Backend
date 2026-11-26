import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const zoneSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    ZoneName: { type: String, required: true, unique: true, trim: true },
    Region: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.region,
    },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

export const Zone = mongoose.model(REFS.zone, zoneSchema);
