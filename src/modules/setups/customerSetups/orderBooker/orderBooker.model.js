import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const text = { type: String, trim: true };

const orderBookerSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    OrderBookerName: { ...text, required: true },
    Vendor: { type: mongoose.Schema.Types.ObjectId, ref: REFS.vendor, required: true },
    salesFlowRef: { ...text, required: true },
    PhoneNumber: text,
    Cnic: text,
    Address: text,
    // backend banata hai: vendor code + order booker code (e.g. "0205")
    masterCode: { ...text, required: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

export const OrderBooker = mongoose.model(
  "Product-OrderBooker",
  orderBookerSchema,
);
