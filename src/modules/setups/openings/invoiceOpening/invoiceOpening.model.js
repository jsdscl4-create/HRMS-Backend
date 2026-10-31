import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const invoiceLineSchema = new mongoose.Schema(
  {
    id: { type: mongoose.Schema.Types.Mixed },
    Client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.customer,
      required: true,
    },
    Invoice: { type: String, trim: true },
    Amount: { type: Number, default: 0 },
    RemaingAmount: { type: mongoose.Schema.Types.Mixed },
  },
  { _id: false, id: false, strict: false },
);

const invoiceOpeningSchema = new mongoose.Schema(
  {
    DateStart: { type: String, required: true, trim: true },
    DateEnd: { type: String, required: true, trim: true },
    InvoiceData: { type: [invoiceLineSchema], default: [] },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "invoice-openings" },
);

invoiceOpeningSchema.index({ DateStart: 1, DateEnd: 1 });
invoiceOpeningSchema.index({ "InvoiceData.Client": 1 });

export const InvoiceOpening = mongoose.model(
  "Invoice-Opening",
  invoiceOpeningSchema,
);
