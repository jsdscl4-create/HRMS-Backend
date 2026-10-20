import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const { Schema } = mongoose;

const emptyToUndefined = (v) => (v === "" || v === null ? undefined : v);

const ReciptLineSchema = new Schema(
  {
    id: { type: Number },
    Account: {
      type: Schema.Types.ObjectId,
      ref: REFS.chartOfAccount,
      set: emptyToUndefined,
    },
    store: {
      type: Schema.Types.ObjectId,
      ref: REFS.store,
      set: emptyToUndefined,
    },
    Client: {
      type: Schema.Types.ObjectId,
      ref: REFS.customer,
      set: emptyToUndefined,
    },
    Debit: { type: Number, default: 0 },
    Credit: { type: Number, default: 0 },
    Ref: { type: String, default: "" },
    ClientRef2: { type: String, default: "" },
    show: { type: String, default: "false" },
    Narration: { type: String, default: "" },
  },
  { _id: false },
);

const PaymentRecivedSchema = new Schema(
  {
    Ref: { type: String, trim: true, default: "" },
    ReciptNumber: { type: String, required: true, unique: true, trim: true },
    ReciptDate: { type: String, required: true, trim: true },
    PaidTo: { type: String, trim: true, default: "" },
    ReciptMainAccount: {
      type: Schema.Types.ObjectId,
      ref: REFS.chartOfAccount,
      set: emptyToUndefined,
    },
    ReciptData: {
      type: [ReciptLineSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one receipt line is required",
      ],
    },
    status: {
      type: String,
      enum: ["Pending", "Accepted", "Rejected"],
      default: "Pending",
    },
    Type: { type: String, trim: true, default: "" },
    Voucher: { type: Schema.Types.ObjectId, ref: REFS.voucher },
    RejectReson: { type: String, trim: true, default: "" },
    forDis: { type: String, enum: ["Yes", "No"], default: "No" },
    isAdvance: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "paymentreciveds" },
);

export const PaymentReceived = mongoose.model(
  REFS.paymentReceived,
  PaymentRecivedSchema,
);
export default PaymentReceived;
