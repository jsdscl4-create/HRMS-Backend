import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const priceListLineSchema = new mongoose.Schema(
  {
    Product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    TPSale: { type: Number, required: true },
    T0: { type: Number, required: true },
    ClaimableScheme: { type: Number, required: true },
    UnclaimableScheme: { type: Number, required: true },
    SchemeStartDate: { type: String, required: true, trim: true },
    SchemeEndDate: { type: String, required: true, trim: true },
    IsSchemeRS: { type: Boolean, default: false },
    Scheme: { type: Number, required: true },
    isSchemeBox: { type: Boolean, default: false },
    schemeBox: { type: Number, default: 0 },
    onBox: { type: Number, default: 0 },
    "Discount%": { type: Number, required: true },
    Net: { type: Number, required: true },
  },
  { _id: false, id: false, strict: false },
);

const priceListSchema = new mongoose.Schema(
  {
    PriceListDate: { type: String, required: true, trim: true },
    PriceListName: { type: String, required: true, trim: true },
    PriceListData: { type: [priceListLineSchema], required: true },
    PriceListNumber: { type: String, required: true, unique: true, trim: true },
    PriceListStatus: { type: String, required: true, trim: true },
    SchemeDateFrom: { type: String, trim: true },
    SchemeDateTo: { type: String, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "pricelists" },
);

export const PriceList = mongoose.model(REFS.priceList, priceListSchema);
