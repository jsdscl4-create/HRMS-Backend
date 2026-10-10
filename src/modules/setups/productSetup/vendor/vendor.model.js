import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const { Schema } = mongoose;

const percent = { type: Number, min: 0, max: 100 };
const amount = { type: Number, min: 0 };

const vendorSchema = new Schema(
  {
    // backend se auto generate hota hai (01, 02, 03 ...)
    code: { type: String, required: true, unique: true, trim: true },
    VendorName: { type: String, required: true, unique: true, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    Address: { type: String, trim: true },
    NTN: { type: String, trim: true },
    STN: { type: String, trim: true },
    Fax: { type: String, trim: true },
    WebSite: { type: String, trim: true },
    ContactPerson: { type: String, trim: true },
    PurchaseDate: { type: Date },
    Zone: { type: String, trim: true },
    Department: { type: String, trim: true },
    Transport: { type: String, trim: true },
    PriceList: { type: String, trim: true },
    DepPercent: percent,
    TargetedDiscountPercent: percent,
    TargetedDiscount: amount,
    CashDiscountPercent: percent,
    CashDiscountAmount: amount,
    AdvanceDiscountPercent: percent,
    AdvanceDiscountAmount: amount,
    // optional + unique: sparse na ho to doosra khali vendor duplicate error dega
    salesFlowRef: { type: String, trim: true, unique: true, sparse: true },
    ShortCode: { type: String, trim: true, unique: true, sparse: true },
    Store: { type: [{ type: Schema.Types.ObjectId, ref: REFS.store }], index: true },
    // is vendor ke order bookers ka last number (delete ke baad reuse nahi hota)
    LastOrderBookerNo: { type: Number, default: 0, min: 0 },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

// model name REFS.vendor ("vendors") rakha hai taake user.model ka Vendor ref isi se populate ho
export const Vendor = mongoose.model(REFS.vendor, vendorSchema);
