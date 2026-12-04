import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import EmployeeBadDebtAccountModal from "../../../../model/employeeBadDebtAccount.model.js";
import EmployeeEBFAccountModal from "../../../../model/employeeEbfAccount.model.js";
import EmployeeLoanAccountModal from "../../../../model/employeeLoanAccount.model.js";

const AGG = { allowDiskUse: true };

/** JS-ERP Advance accounts live in EmployeeAdvanceAccount (not AdvanceAccount). */
const employeeAdvanceAccountSchema = new mongoose.Schema(
  {
    empId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
    name: { type: String, default: "" },
    account: { type: String, default: "" },
  },
  { timestamps: true, collection: "EmployeeAdvanceAccount" },
);
const EmployeeAdvanceAccountModal =
  mongoose.models.EmployeeAdvanceAccount ||
  mongoose.model("EmployeeAdvanceAccount", employeeAdvanceAccountSchema);

const toMatchIds = (ids = []) => {
  const out = [];
  for (const id of ids) {
    const str = String(id || "").trim();
    if (!str) continue;
    out.push(str);
    if (mongoose.Types.ObjectId.isValid(str)) {
      try {
        out.push(new mongoose.Types.ObjectId(str));
      } catch {
        /* skip */
      }
    }
  }
  return out;
};

/** VoucherDate → YYYY-MM-DD (string or BSON Date). */
const voucherDateKey = {
  $substrBytes: [{ $toString: { $ifNull: ["$VoucherDate", ""] } }, 0, 10],
};

export const EMPLOYEE_LEDGER_TYPES = {
  EBF: {
    field: "EBF",
    label: "EBF",
    Account: EmployeeEBFAccountModal,
    openingCollection: "EBF-Opening",
  },
  Loan: {
    field: "Loan",
    label: "Loan",
    Account: EmployeeLoanAccountModal,
    openingCollection: "Loan-Opening",
  },
  Advance: {
    field: "Advance",
    label: "Advance",
    Account: EmployeeAdvanceAccountModal,
    openingCollection: null,
  },
  BadDebt: {
    field: "BadDebt",
    label: "Bad Debt",
    Account: EmployeeBadDebtAccountModal,
    openingCollection: "HrBadDebt",
  },
};

export class EmployeeLedgerRepository {
  async findAccounts(type, employeeId = "") {
    const config = EMPLOYEE_LEDGER_TYPES[type];
    if (!config?.Account) return [];

    let accountQuery = {};
    if (employeeId) {
      const empKey = String(employeeId).trim();
      accountQuery = {
        $or: [{ empId: empKey }, { _id: empKey }],
      };
      if (mongoose.Types.ObjectId.isValid(empKey)) {
        const oid = new mongoose.Types.ObjectId(empKey);
        accountQuery.$or.push({ _id: oid }, { empId: oid });
      }
    }

    return config.Account.find(accountQuery).sort({ name: 1 }).lean();
  }

  async findOpeningBook(collectionName, startDate) {
    if (!collectionName || !startDate) return null;
    const db = mongoose.connection.db;
    if (!db) return null;
    return db.collection(collectionName).findOne({
      DateStart: { $lte: String(startDate) },
      DateEnd: { $gte: String(startDate) },
      softDelete: { $ne: true },
    });
  }

  /**
   * Voucher lines tagged with VoucharData.<field> = employee account id.
   * Same as old GernalLager employeeVoucherLines (no posted-only filter).
   */
  async findVoucherLines(field, ids, from, to, lineType) {
    if (!ids.length || !from || !to || from > to) return [];
    const matchIds = toMatchIds(ids);
    const accountPath = `VoucharData.${field}`;

    return Voucher.collection
      .aggregate(
        [
          {
            $match: {
              softDelete: { $ne: true },
              [accountPath]: { $in: matchIds },
            },
          },
          { $addFields: { _voucherDay: voucherDateKey } },
          {
            $match: {
              _voucherDay: { $gte: String(from), $lte: String(to) },
            },
          },
          { $unwind: "$VoucharData" },
          { $match: { [accountPath]: { $in: matchIds } } },
          {
            $project: {
              id: "$_id",
              Account: `$VoucharData.${field}`,
              VoucherNumber: 1,
              VoucherType: 1,
              status: 1,
              VoucherDate: "$_voucherDay",
              Credit: { $ifNull: ["$VoucharData.Credit", 0] },
              Debit: { $ifNull: ["$VoucharData.Debit", 0] },
              Type: { $literal: lineType },
              Slip: "$VoucharData.Slip",
              store: {
                $ifNull: [
                  "$VoucharData.store",
                  { $ifNull: ["$VoucharData.Store", "0"] },
                ],
              },
              ChqNumber: { $ifNull: ["$ChequeNumber", "$Cheque"] },
              Narration: "$VoucharData.Narration",
              Ref: {
                $ifNull: ["$VoucharData.ClientRef2", "$VoucharData.Ref"],
              },
            },
          },
        ],
        AGG,
      )
      .toArray();
  }
}
