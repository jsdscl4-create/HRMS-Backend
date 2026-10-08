import mongoose from "mongoose";

const LoanAccountSchema = new mongoose.Schema(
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
  { timestamps: true, collection: "LoanAccount" },
);

const LoanAccountModal = mongoose.model("LoanAccount", LoanAccountSchema);

export default LoanAccountModal;
