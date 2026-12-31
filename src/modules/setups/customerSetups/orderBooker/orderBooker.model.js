import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const text = { type: String, trim: true };

const orderBookerSchema = new mongoose.Schema(
  {
    // har booker ek vendor se belong karta hai
    Vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.vendor,
      required: true,
    },
    // create par generateOrderBookerCode se bante hain, client nahi bhejta
    VendorCode: { ...text, required: true },
    // vendor-scoped sequential: vendor 01 me 01,02... vendor 02 me bhi 01,02...
    OrderBookerCode: { ...text, required: true },
    // VendorCode + OrderBookerCode  e.g. "0106"
    MasterCode: { ...text, required: true, unique: true },
    OrderBookerName: { ...text, required: true },
    Status: { ...text, default: "Active" },
    salesFlowRef: { ...text, required: true },
    PhoneNumber: text,
    // Gate only: when true, realize-credit SMS may go to the customer. Never a recipient.
    isMessage: { type: Boolean, default: false },
    Cnic: text,
    Address: text,
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

// OrderBookerCode / Name akela unique nahi: do vendors ke paas same code/name ho sakta hai
orderBookerSchema.index({ Vendor: 1, OrderBookerCode: 1 }, { unique: true });
orderBookerSchema.index({ Vendor: 1, OrderBookerName: 1 }, { unique: true });

export const OrderBooker = mongoose.model(
  "Product-OrderBooker",
  orderBookerSchema,
);
