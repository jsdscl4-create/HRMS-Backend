import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const channelSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    ChanneName: { type: String, required: true, unique: true, trim: true },
    ChanneType: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.channelType,
      required: true,
    },
    DiscountType: { type: String, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

export const Channel = mongoose.model("Channel", channelSchema);
