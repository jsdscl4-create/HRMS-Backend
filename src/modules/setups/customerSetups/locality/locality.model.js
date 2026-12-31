import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const localitySchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    LocalityName: { type: String, required: true, unique: true, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

export const Locality = mongoose.model("Locality", localitySchema);
