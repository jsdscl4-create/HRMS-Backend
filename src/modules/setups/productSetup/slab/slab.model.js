import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const { Schema } = mongoose;

const slabRowSchema = new Schema(
  {
    from: { type: Number, required: true, min: 0 },
    to: { type: Number, required: true, min: 0 },
    percentage: { type: Number, required: true, min: 0, max: 100 },
  },
  { _id: false },
);

const slabSchema = new Schema(
  {
    // PriceList model abhi bana nahi, is liye sirf id store hoti hai (populate/exist check nahi)
    priceList: { type: Schema.Types.ObjectId, ref: REFS.priceList, required: true },
    fromAmount: { type: Number, required: true, min: 0 },
    toAmount: { type: Number, required: true, min: 0 },
    maxPercentage: { type: Number, required: true, min: 0, max: 100 },
    // khali nahi ho sakti. default nahi diya taake bhejna na bhoolne par "required" fail ho
    slabRows: {
      type: [slabRowSchema],
      default: undefined,
      required: [true, "Slab rows are required"],
      validate: {
        validator: (rows) => Array.isArray(rows) && rows.length > 0,
        message: "Slab rows cannot be empty",
      },
    },
    status: { type: String, enum: ["Active", "InActive"], default: "Active" },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

// ek price list ka sirf ek slab. partial index: delete hua slab dobara banane se na roke
slabSchema.index(
  { priceList: 1 },
  { unique: true, partialFilterExpression: { softDelete: { $ne: true } } },
);

// model name REFS.slab ("Slab") rakha hai, collection "slabs" banti hai
export const Slab = mongoose.model(REFS.slab, slabSchema);
