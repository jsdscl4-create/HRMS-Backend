import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const groupSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    Zone: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.zone,
      required: true,
    },
    GroupName: { type: String, required: true, unique: true, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

export const Group = mongoose.model(REFS.group, groupSchema);
