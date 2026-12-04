import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const clientLineSchema = new mongoose.Schema(
  {
    Client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.customer,
      required: true,
    },
    Debit: { type: Number, default: 0 },
    Credit: { type: Number, default: 0 },
    store: { type: mongoose.Schema.Types.ObjectId, ref: REFS.store },
    Location: { type: mongoose.Schema.Types.ObjectId, ref: REFS.location },
  },
  { _id: false, id: false },
);

const clientOpeningSchema = new mongoose.Schema(
  {
    DateStart: { type: String, required: true, trim: true },
    DateEnd: { type: String, required: true, trim: true },
    ClientData: { type: [clientLineSchema], default: [] },
    Status: { type: String, required: true, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "client-openings" },
);

clientOpeningSchema.index({ DateStart: 1, DateEnd: 1 });

export const ClientOpening = mongoose.model(
  "Client-Opening",
  clientOpeningSchema,
);
