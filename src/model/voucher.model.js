import mongoose from "mongoose";
import { asNum } from "../utils/number.js";
import { emptyToUndefined } from "../utils/value.js";
import { REFS } from "./user.model.js";

const toNumber = asNum;
const toBoolStatus = (v) => {
  if (v === true || v === 1) return true;
  if (v === false || v === 0 || v == null || v === "") return false;
  const value = String(v).trim().toLowerCase();
  return value === "true" || value === "1" || value === "post";
};

const voucherItemSchema = new mongoose.Schema(
  {
    id: { type: Number },
    Account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.chartOfAccount,
      required: true,
    },
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.store,
      set: emptyToUndefined,
    },
    Client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.customer,
      set: emptyToUndefined,
    },
    EBF: { type: String, trim: true, default: "" },
    Loan: { type: String, trim: true, default: "" },
    Advance: { type: String, trim: true, default: "" },
    Distrbutor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.distributor,
      set: emptyToUndefined,
    },
    Transporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.transporter,
      set: emptyToUndefined,
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.vendor,
      set: emptyToUndefined,
    },
    Debit: { type: Number, default: 0, set: toNumber },
    Credit: { type: Number, default: 0, set: toNumber },
    Ref: { type: String, trim: true },
    ClientRef2: { type: String, trim: true },
    Narration: { type: String, trim: true },
    Slip: { type: String, trim: true },
    show: { type: Boolean },
  },
  { strict: false },
);

voucherItemSchema.pre("validate", function exclusiveDebitCreditRow() {
  const debit = toNumber(this.Debit);
  const credit = toNumber(this.Credit);
  if (debit > 0 && credit > 0) {
    this.invalidate("Credit", "Enter either Debit or Credit");
  }
});

const voucherSchema = new mongoose.Schema(
  {
    VoucherType: {
      type: String,
      required: true,
      trim: true,
      enum: [
        "BR",
        "CR",
        "BP",
        "CP",
        "JV",
        "PR",
        "Prr",
        "SL",
        "SR",
        "ETI",
        "ETO",
        "PRC",
        "DSL",
        "Co",
        "CoR",
        "RSO",
        "DCV",
      ],
    },
    VoucherNumber: { type: String, required: true, unique: true, trim: true },
    VoucherDate: { type: Date, required: true },
    PaidTo: { type: String, trim: true },
    PaidFor: { type: String, trim: true },
    Type: { type: String, trim: true },
    Ref: { type: String, trim: true },
    Cheque: { type: String, trim: true },
    Remarks: { type: String, trim: true },
    VoucherMainAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.chartOfAccount,
      set: emptyToUndefined,
    },
    VoucharData: {
      type: [voucherItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one voucher row is required",
      ],
    },
    // Legacy rows store "Post" / "false" / "UnPost"; Mixed keeps those readable.
    status: { type: mongoose.Schema.Types.Mixed, default: false, set: toBoolStatus },
    ChequeNumber: { type: String, trim: true },
    ChequeBook: { type: String, trim: true },
    TotalDebit: { type: Number, default: 0, set: toNumber },
    TotalCredit: { type: Number, default: 0, set: toNumber },
    invoiceData: { type: [mongoose.Schema.Types.Mixed], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "vouchers" },
);

const stampInvoiceStoreOnDoc = async function stampInvoiceStoreOnDoc() {
  const { stampVoucherStoresFromInvoice } = await import(
    "../utils/salesInvoiceVoucherStore.js"
  );
  await stampVoucherStoresFromInvoice(this, this.$session?.() || null);
};

const stampInvoiceStoreOnUpdate = async function stampInvoiceStoreOnUpdate() {
  const update = this.getUpdate?.() || {};
  const set = update.$set && typeof update.$set === "object" ? update.$set : update;
  if (!Array.isArray(set.VoucharData)) return;

  const existing = await this.model
    .findOne(this.getQuery())
    .session(this.getOptions?.().session || null)
    .lean();
  if (!existing) return;

  const next = {
    ...existing,
    ...set,
    VoucharData: set.VoucharData,
  };
  const { stampVoucherStoresFromInvoice } = await import(
    "../utils/salesInvoiceVoucherStore.js"
  );
  await stampVoucherStoresFromInvoice(
    next,
    this.getOptions?.().session || null,
  );

  if (update.$set && typeof update.$set === "object") {
    update.$set.VoucharData = next.VoucharData;
  } else {
    update.VoucharData = next.VoucharData;
  }
  this.setUpdate(update);
};

voucherSchema.pre("validate", stampInvoiceStoreOnDoc);
voucherSchema.pre("findOneAndUpdate", stampInvoiceStoreOnUpdate);
voucherSchema.pre("updateOne", stampInvoiceStoreOnUpdate);

voucherSchema.pre("validate", function balancedVoucharData() {
  const rows = Array.isArray(this.VoucharData) ? this.VoucharData : [];
  // Compare in integer cents — float sum of 2-dp amounts can be 0.0100000002.
  let debitCents = 0;
  let creditCents = 0;
  for (const row of rows) {
    debitCents += Math.round(toNumber(row?.Debit) * 100);
    creditCents += Math.round(toNumber(row?.Credit) * 100);
  }
  if (debitCents !== creditCents) {
    this.invalidate(
      "VoucharData",
      "Total debit must equal total credit",
    );
  }
});

voucherSchema.index({ "VoucharData.Client": 1 });
voucherSchema.index({ "VoucharData.Distrbutor": 1 });
voucherSchema.index({ "VoucharData.ClientRef2": 1 });
// Invoice Payment Aging looks vouchers up by invoice ref in all three places.
voucherSchema.index({ "VoucharData.Ref": 1 });
voucherSchema.index({ "VoucharData.ChqRef.ref": 1 });
voucherSchema.index({ VoucherType: 1, VoucherDate: -1 });
voucherSchema.index({ VoucherDate: 1, "VoucharData.EBF": 1 });
voucherSchema.index({ VoucherDate: 1, "VoucharData.Loan": 1 });
voucherSchema.index({ VoucherDate: 1, "VoucharData.Advance": 1 });

export const Voucher = mongoose.model("Voucher", voucherSchema);
export default Voucher;
