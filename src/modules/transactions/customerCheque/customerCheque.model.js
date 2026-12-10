import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";
import { emptyToUndefined } from "../../../utils/value.js";

const { Schema } = mongoose;

const InvoiceSchema = new Schema(
  {
    invoice: { type: String, required: true, trim: true },
    Amount: { type: Number, required: true, default: 0 },
    Type: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const ChqItemSchema = new Schema(
  {
    id: { type: Number },
    Amount: { type: Number, required: true, default: 0 },
    chq: { type: String, required: true, trim: true },
    BankName: { type: String, required: true, trim: true },
    staus: { type: String, trim: true, default: "Pending" },
    Invoice: { type: String, required: true, trim: true },
    RealizeDate: { type: String, trim: true, default: "" },
    Type: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const CHQ_STATUS = [
  "Pending",
  "Received",
  "Rejected",
  "Deposit",
  "Return To Customer",
  "Bounce",
  "Clear",
];

const GroupedSchema = new Schema(
  {
    chq: { type: String, required: true, trim: true },
    status: {
      type: String,
      trim: true,
      enum: CHQ_STATUS,
      default: "Pending",
    },
    items: { type: [ChqItemSchema], default: [] },
    knockoffReversed: { type: Boolean, default: false },
    /** Set when status → Received / Rejected */
    RecOrRejectDate: { type: String, trim: true, default: "" },
    /** Set when status → Deposit / Return To Customer */
    DepositOrReturn: { type: String, trim: true, default: "" },
    Bank: {
      type: Schema.Types.ObjectId,
      ref: REFS.chartOfAccount,
      set: emptyToUndefined,
    },
    Voucher: { type: Schema.Types.ObjectId, ref: REFS.voucher },
  },
  { _id: false },
);

const CustomerChqReceivedSchema = new Schema(
  {
    Code1: { type: String, trim: true, default: "" },
    ChqDate: { type: String, required: true, trim: true },
    Customer: {
      type: Schema.Types.ObjectId,
      ref: REFS.customer,
      required: true,
    },
    Store: {
      type: Schema.Types.ObjectId,
      ref: REFS.store,
      set: emptyToUndefined,
    },
    status: {
      type: String,
      trim: true,
      enum: CHQ_STATUS,
      default: "Pending",
    },
    invoiceArray: { type: [InvoiceSchema], default: [] },
    table: {
      type: [ChqItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one cheque row is required",
      ],
    },
    grouped: { type: [GroupedSchema], default: [] },
    knockoffReversed: { type: Boolean, default: false },
    Voucher: { type: Schema.Types.ObjectId, ref: REFS.voucher },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "customerchqreceiveds" },
);

export { CHQ_STATUS };

export const CustomerChqReceived = mongoose.model(
  REFS.customerChqReceived,
  CustomerChqReceivedSchema,
);

export default CustomerChqReceived;
