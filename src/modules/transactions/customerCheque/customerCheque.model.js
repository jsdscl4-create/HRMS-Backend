import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";
import { emptyToUndefined } from "../../../utils/value.js";
import { CUSTOMER_CHEQUE_WRITE_COLLECTION } from "../../../utils/customerChequeLifecycle.js";

const { Schema } = mongoose;

const InvoiceSchema = new Schema(
  {
    invoice: { type: String, required: true, trim: true },
    Amount: { type: Number, required: true, default: 0 },
    Type: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: false },
);

const ChqItemSchema = new Schema(
  {
    id: { type: Schema.Types.Mixed },
    Amount: { type: Schema.Types.Mixed, default: 0 },
    chq: { type: String, required: true, trim: true },
    BankName: { type: String, trim: true, default: "" },
    Bank: { type: String, trim: true, default: "" },
    staus: { type: String, trim: true, default: "Pending" },
    status: { type: String, trim: true, default: "Pending" },
    Invoice: { type: String, required: true, trim: true },
    RealizeDate: { type: String, trim: true, default: "" },
    Type: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: false },
);

const CHQ_STATUS = [
  "Pending",
  "Received",
  "Rejected",
  "Reject",
  "Deposit",
  "Return To Customer",
  "ReturntoCustomer",
  "Return to customer",
  "Bounce",
  "Clear",
  "Realize",
  "false",
  "true",
];

const GroupedSchema = new Schema(
  {
    chq: { type: String, required: true, trim: true },
    status: { type: String, trim: true, default: "Pending" },
    items: { type: [ChqItemSchema], default: [] },
    knockoffReversed: { type: Boolean, default: false },
    RecOrRejectDate: { type: String, trim: true, default: "" },
    DepositOrReturn: { type: String, trim: true, default: "" },
    Bank: { type: Schema.Types.Mixed, set: emptyToUndefined },
    Voucher: { type: Schema.Types.Mixed },
  },
  { _id: false, strict: false },
);

const CustomerChqReceivedSchema = new Schema(
  {
    code: { type: String, trim: true, default: "" },
    Code1: { type: String, trim: true, default: "" },
    ChqDate: { type: String, required: true, trim: true },
    Customer: { type: Schema.Types.Mixed, required: true },
    Store: { type: Schema.Types.Mixed, set: emptyToUndefined },
    status: { type: String, trim: true, default: "false" },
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
    remainingCutApplied: { type: Boolean, default: false },
    knockoffOnAdd: { type: Boolean, default: false },
    Voucher: { type: Schema.Types.Mixed },
    createdBy: { type: Schema.Types.Mixed },
  },
  {
    timestamps: true,
    collection: CUSTOMER_CHEQUE_WRITE_COLLECTION,
    strict: false,
  },
);

export { CHQ_STATUS };

export const CustomerChqReceived = mongoose.model(
  REFS.customerChqReceived,
  CustomerChqReceivedSchema,
);

export default CustomerChqReceived;
