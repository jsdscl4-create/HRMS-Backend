import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const { Schema } = mongoose;

const categorySchema = new Schema(
  {
    // backend se auto generate hota hai. Har vendor ke andar 01, 02, 03 ... chalta hai,
    // is liye code akela unique nahi, (vendor + code) unique hai (neeche index dekhein)
    code: { type: String, required: true, trim: true },
    CategoryName: { type: String, required: true, trim: true },
    // vendor ki _id (pehle String thi)
    vendor: { type: Schema.Types.ObjectId, ref: REFS.vendor, required: true },
    // backend banata hai: vendor code + category code (vendor 03, category 01 => 0301)
    mastercode: { type: String, required: true, unique: true, trim: true },
    salesFlowRef: { type: String, trim: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

// ek vendor ke andar category ka code repeat nahi hoga (alag vendors me 01 dobara aa sakta hai)
categorySchema.index({ vendor: 1, code: 1 }, { unique: true });

// ek vendor ke andar category ka naam repeat nahi hoga (alag vendors me ho sakta hai)
categorySchema.index({ vendor: 1, CategoryName: 1 }, { unique: true });

// model name REFS.category ("product-categories") rakha hai, collection ka naam purane model jaisa hi hai
export const Category = mongoose.model(REFS.category, categorySchema);
