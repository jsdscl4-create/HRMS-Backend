import mongoose from "mongoose";
import { REFS } from "./user.model.js";
const designationSchema = new mongoose.Schema(
  {
    // server pad3 (001, 002 ...). sparse: old rows created before codes existed
    code: { type: String, unique: true, sparse: true, trim: true },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
      index: true,
    },
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, trim: true, default: "" },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);
export const Designation = mongoose.model("Designation", designationSchema);
