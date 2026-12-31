import mongoose from "mongoose";
import { REFS } from "./user.model.js";

const leaveTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    maxDays: { type: Number, required: true, min: 1 },
    gender: { type: String, enum: ["all", "male", "female"], default: "all" }, // Maternity = female
    active: { type: Boolean, default: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);
export const LeaveType = mongoose.model("LeaveType", leaveTypeSchema);
