import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const { Schema } = mongoose;

const masterSkuSchema = new Schema(
  {
    // backend se auto generate hota hai. Har brand ke andar 001, 002, 003 ... chalta hai,
    // is liye code akela unique nahi, (Brand + code) unique hai (neeche index dekhein)
    code: { type: String, required: true, trim: true },
    MasterSkuName: { type: String, required: true, trim: true },
    // brand ki _id (pehle String thi)
    Brand: { type: Schema.Types.ObjectId, ref: REFS.brand, required: true },
    // backend banata hai: brand ka mastercode + apna code (040302 + 001 => 040302001)
    mastercode: { type: String, required: true, unique: true, trim: true },
    salesFlowRef: { type: String, required: true, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

// ek brand ke andar master sku ka code repeat nahi hoga (alag brands me 001 dobara aa sakta hai)
masterSkuSchema.index({ Brand: 1, code: 1 }, { unique: true });

// NOTE: pehle Brand par unique tha, jis se ek brand ka sirf ek master sku ban sakta tha.
// Ab ek brand ke andar master sku ka naam repeat nahi hoga (alag brands me ho sakta hai)
masterSkuSchema.index({ Brand: 1, MasterSkuName: 1 }, { unique: true });

// model name REFS.masterSku ("product-masterskus") rakha hai, collection ka naam purane model jaisa hi hai
export const MasterSku = mongoose.model(REFS.masterSku, masterSkuSchema);
