import mongoose from "mongoose";

const EmployeeBadDebtAccountSchema = new mongoose.Schema(
  {
    empId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      unique: true,
    },
    name: { type: String, required: true },
    account: { type: String, default: "" },
    AccountRef: { type: String, default: "" },
    Store: { type: String, default: "0" },
  },
  { timestamps: true, collection: "EmployeeBadDebtAccount" },
);

const EmployeeBadDebtAccountModal = mongoose.model(
  "EmployeeBadDebtAccount",
  EmployeeBadDebtAccountSchema,
);

export default EmployeeBadDebtAccountModal;
