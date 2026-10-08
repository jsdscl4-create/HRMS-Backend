import mongoose from "mongoose";

const BadDebtAccountSchema = new mongoose.Schema(
  {
    empId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      unique: true,
    },
    name: { type: String, required: true },
    account: { type: String, default: "" },
  },
  { timestamps: true, collection: "BadDebtAccount" },
);

const BadDebtAccountModal = mongoose.model(
  "BadDebtAccount",
  BadDebtAccountSchema,
);

export default BadDebtAccountModal;
