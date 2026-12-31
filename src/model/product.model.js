import mongoose from "mongoose";
import { REFS } from "./user.model.js";

const productSchema = new mongoose.Schema(
  {
    code: { type: String, trim: true },
    ProductName: { type: String, trim: true },
    MasterSKu: { type: String, trim: true },
    mastercode: { type: String, trim: true },
    salesFlowRef: { type: String, trim: true },
    OpeningRate: { type: String, trim: true },
    TPPurchase: { type: String, trim: true },
    TPSale: { type: String, trim: true },
    SaleTaxAmount: { type: String, trim: true },
    SaleTaxPercent: { type: String, trim: true },
    KG: { type: String, trim: true },
    BoxinKg: { type: String, trim: true },
    PcsinBox: { type: String, trim: true },
    SkuType: { type: String, trim: true },
    SaleTaxBy: { type: String, trim: true },
    RetailPrice: { type: String, trim: true },
    CodeRef: { type: String, trim: true },
    AccountCode: { type: String, trim: true },
    RevenueAccountCode: { type: String, trim: true },
  },
  { strict: false, collection: "products" },
);

export const Product = mongoose.model(REFS.product, productSchema);
