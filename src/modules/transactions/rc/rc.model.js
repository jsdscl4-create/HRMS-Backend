import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const rcItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    ctn: { type: Number, default: 0 },
    box: { type: Number, default: 0 },
    /** Persisted (ctn × BoxinCarton) + box for reports that sum totalBox. */
    totalBox: { type: Number, default: 0 },
  },
  { _id: false },
);

const rcSchema = new mongoose.Schema(
  {
    RcCode: { type: String, unique: true, required: true, trim: true },
    RcData: {
      type: [rcItemSchema],
      required: true,
      validate: [(v) => Array.isArray(v) && v.length > 0, "At least one product is required"],
    },
    Vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.vendor,
      required: true,
    },
    RcDate: { type: String, required: true, trim: true },
    SalesFlowRef: { type: String, required: true, unique: true, trim: true },
    PostStatus: { type: Boolean, default: false },
    Store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.store,
      required: true,
    },
    Location: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.location,
      required: true,
    },
    createBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.user,
      required: true,
    },
    createDate: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "rcs" },
);

export const Rc = mongoose.model("Rc", rcSchema);
