import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const chqBookSchema = new mongoose.Schema(
  {
    Bank: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.chartOfAccount,
      required: true,
      index: true,
    },
    Cheuques: { type: Array, default: [] },
    CheuquesStart: { type: String, required: true, trim: true },
    CheuquesEnd: { type: String, required: true, trim: true },
    Status: { type: String, default: "False" },
    Prefix: { type: String, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "chqbooks" },
);

export const ChqBook = mongoose.model("ChqBook", chqBookSchema);
