import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const storeSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (STR-001, STR-002 ...)
    code: { type: String, required: true, unique: true, trim: true },
    StoreName: { type: String, required: true, unique: true, trim: true },
    // Location ids this store can operate in (legacy docs may still be a scalar until migration)
    Location: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: REFS.location,
        },
      ],
      required: true,
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: "At least one Location is required",
      },
    },
    BalanceFromAging: { type: Boolean, default: false },
    StockWithoutTax: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

// model name REFS.store ("stores") rakha hai taake user.model ka Store ref isi se populate ho
export const Store = mongoose.model(REFS.store, storeSchema);
