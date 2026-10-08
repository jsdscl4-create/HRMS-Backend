import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const { Schema } = mongoose;

const roleSchema = new Schema(
  {
    // User ka virtual "Roles" isi field se match karta hai
    userId: {
      type: Schema.Types.ObjectId,
      ref: REFS.user,
      required: true,
      index: true,
    },
    permissions: { type: [String], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, versionKey: false },
);

// NOTE: pehle yahan { name: 1 } par unique index tha, lekin schema me "name" hai hi nahi.
// Us se saare documents ka name missing hota aur doosra role insert hote hi duplicate error aata.
// Agar baad me "name" field wapas add karein to: roleSchema.index({ userId: 1, name: 1 }, { unique: true })

export const Role = mongoose.model(REFS.role, roleSchema);
