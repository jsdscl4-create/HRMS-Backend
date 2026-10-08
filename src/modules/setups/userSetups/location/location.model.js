import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const locationSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (LOC-001, LOC-002 ...)
    code: { type: String, required: true, unique: true, trim: true },
    LocationName: { type: String, required: true, unique: true, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

// model name REFS.location ("locations") rakha hai taake user.model ka Location ref isi se populate ho
export const Location = mongoose.model(REFS.location, locationSchema);
