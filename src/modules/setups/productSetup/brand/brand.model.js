import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const { Schema } = mongoose;

const brandSchema = new Schema(
  {
    // backend se auto generate hota hai. Har category ke andar 01, 02, 03 ... chalta hai,
    // is liye code akela unique nahi, (category + code) unique hai (neeche index dekhein)
    code: { type: String, required: true, trim: true },
    BrandName: { type: String, required: true, trim: true },
    // category ki _id (pehle String thi)
    category: { type: Schema.Types.ObjectId, ref: REFS.category, required: true },
    // backend banata hai: category ka mastercode + brand code (0302 + 01 => 030201)
    mastercode: { type: String, required: true, unique: true, trim: true },
    salesFlowRef: { type: String, trim: true },
    // "Yes" => Sales Dump With Cost charges 2% of gross as marketing expense
    MarketingExpence: { type: String, trim: true },
    // optional + unique: sparse na ho to doosra khali brand duplicate error dega
    CodeRef: { type: String, trim: true, unique: true, sparse: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

// ek category ke andar brand ka code repeat nahi hoga (alag categories me 01 dobara aa sakta hai)
brandSchema.index({ category: 1, code: 1 }, { unique: true });

// ek category ke andar brand ka naam repeat nahi hoga (alag categories me ho sakta hai)
brandSchema.index({ category: 1, BrandName: 1 }, { unique: true });

// model name REFS.brand ("product-brands") rakha hai
export const Brand = mongoose.model(REFS.brand, brandSchema);
