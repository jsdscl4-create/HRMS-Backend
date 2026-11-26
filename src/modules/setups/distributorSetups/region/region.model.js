import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const regionSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    RegionName: { type: String, required: true, unique: true, trim: true },
    // Legacy: Group was required under Zone→Group→Region. Kept optional for old rows.
    Group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.group,
    },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

export const Region = mongoose.model(REFS.region, regionSchema);
