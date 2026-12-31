import mongoose from "mongoose";
import { REFS } from "./user.model.js";

const departmentSchema = new mongoose.Schema(
  {
    // server pad3 (001, 002 ...). sparse: old rows created before codes existed
    code: { type: String, unique: true, sparse: true, trim: true },
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, trim: true, default: "" },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);
export const Department = mongoose.model("Department", departmentSchema);
