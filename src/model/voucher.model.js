import mongoose from "mongoose";
import { REFS } from "./user.model.js";

const voucherItemSchema = new mongoose.Schema(
  {
    Account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.chartOfAccount,
      required: true,
    },
    Debit: { type: Number, default: 0 },
    Credit: { type: Number, default: 0 },
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.store,
    },
    Client: { type: String },
    ClientRef2: { type: String },
  },
  { strict: false },
);

const voucherSchema = new mongoose.Schema(
  {
    VoucherType: { type: String, required: true, trim: true },
    Ref: { type: String, trim: true },
    VoucherNumber: { type: String, required: true, unique: true, trim: true },
    VoucherDate: { type: String, required: true, trim: true },
    VoucherMainAccount: { type: String, trim: true },
    VoucharData: {
      type: [voucherItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one voucher row is required",
      ],
    },
    status: { type: String, default: "Unpost", trim: true },
    PaidFor: { type: String, trim: true },
    ChequeNumber: { type: String, trim: true },
    ChequeBook: { type: String, trim: true },
    TotalDebit: { type: String, trim: true },
    TotalCredit: { type: String, trim: true },
    PaidTo: { type: String, trim: true },
    Remarks: { type: String, trim: true },
    Type: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    createDate: { type: String, trim: true },
  },
  { timestamps: true, collection: "vouchers" },
);

voucherSchema.index({ "VoucharData.Client": 1 });
voucherSchema.index({ "VoucharData.ClientRef2": 1 });

export const Voucher = mongoose.model("Voucher", voucherSchema);
export default Voucher;
