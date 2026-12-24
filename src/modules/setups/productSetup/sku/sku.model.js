import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const { Schema } = mongoose;

// rates / amounts (pehle String the, ab Number taake hisab ho sake)
const money = (required = false) => ({ type: Number, required, min: 0 });
const percent = { type: Number, min: 0, max: 100 };

const skuSchema = new Schema(
  {
    // backend se auto generate hota hai. Har master sku ke andar 0001, 0002, 0003 ... chalta hai,
    // is liye code akela unique nahi, (MasterSKu + code) unique hai (neeche index dekhein)
    code: { type: String, required: true, trim: true },
    ProductName: { type: String, required: true, trim: true },
    // master sku ki _id (pehle String thi)
    MasterSKu: { type: Schema.Types.ObjectId, ref: REFS.masterSku, required: true },
    // backend banata hai: master sku ka mastercode + apna code (030101001 + 0001 => 0301010010001)
    mastercode: { type: String, required: true, unique: true, trim: true },

    OpeningRate: money(true),
    TPPurchase: money(true),
    TPSale: money(true),
    SaleTaxAmount: money(),
    SaleTaxPercent: percent,
    SaleTaxBy: { type: String, required: true, trim: true },
    RetailPrice: money(),

    BoxinCarton: { type: Number, required: true, min: 1 },
    PcsinBox: { type: Number, required: true, min: 1 },

    salesFlowRef: { type: String, trim: true },
    // backend banata hai: vendor ka short code + salesFlowRef.
    // optional + unique: sparse na ho to doosra khali product duplicate error dega
    CodeRef: { type: String, trim: true, unique: true, sparse: true },

    HSCODE: { type: String, trim: true },
    GRAM: { type: Number, min: 0 },
    isForSND: { type: Boolean },
    // naye product par default true; user false bheje to false hi save ho
    IsSchemeRS: { type: Boolean, default: true },
    SaleType: { type: String, trim: true },
    PurchaseDiscountPer: percent,
    // in teen ka matlab/qism abhi tay nahi, is liye text rakha hai
    OpenSindTo: { type: String, trim: true },
    ToWholSale: { type: String, trim: true },
    ToDistriButor: { type: String, trim: true },

    softDelete: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

// ek master sku ke andar sku ka code repeat nahi hoga (alag master skus me 0001 dobara aa sakta hai)
skuSchema.index({ MasterSKu: 1, code: 1 }, { unique: true });

// ek master sku ke andar (naam + salesFlowRef) ka jodi repeat nahi hoga.
// naam wohi ho aur salesFlowRef alag ho to alag product hai, allowed hai.
// salesFlowRef na ho to wo null ginta hai, yani bina salesFlowRef ke same naam do baar nahi ban sakta.
// (same vendor + same salesFlowRef ko CodeRef ka unique index alag se rokta hai)
skuSchema.index(
  { MasterSKu: 1, ProductName: 1, salesFlowRef: 1 },
  { unique: true },
);

// model name REFS.sku ("products") rakha hai, collection ka naam purane "Product" model jaisa hi hai
export const Sku = mongoose.model(REFS.sku, skuSchema);
