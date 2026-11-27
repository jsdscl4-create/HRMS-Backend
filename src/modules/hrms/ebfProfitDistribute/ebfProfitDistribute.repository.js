import mongoose from "mongoose";
import EmployeeEBFAccountModal from "../../../model/employeeEbfAccount.model.js";
import EmployeeLoanAccountModal from "../../../model/employeeLoanAccount.model.js";
import { Voucher } from "../../../model/voucher.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";
import { AccountOpening } from "../../setups/openings/accountOpening/accountOpening.model.js";
import { voucherDateRange } from "../../reports/accountReports/clientLedger/clientLedger.repository.js";
import EbfProfitDistribute from "./ebfProfitDistribute.model.js";

const AGG = { allowDiskUse: true };
const HR_EMPLOYEES = "hremployees";
const HR_DESIGNATIONS = "hrdesignations";

const toAmountExpr = (fieldPath) => ({
  $convert: {
    input: {
      $replaceAll: {
        input: { $toString: { $ifNull: [fieldPath, "0"] } },
        find: ",",
        replacement: "",
      },
    },
    to: "double",
    onError: 0,
    onNull: 0,
  },
});

const monthEndDay = (month) => {
  const [y, m] = String(month || "")
    .split("-")
    .map(Number);
  if (!y || !m) return "";
  const end = new Date(Date.UTC(y, m, 0));
  const dd = String(end.getUTCDate()).padStart(2, "0");
  return `${y}-${String(m).padStart(2, "0")}-${dd}`;
};

const monthStartDay = (month) => {
  const [y, m] = String(month || "")
    .split("-")
    .map(Number);
  if (!y || !m) return "";
  return `${y}-${String(m).padStart(2, "0")}-01`;
};

const toObjectId = (value) => {
  const text = String(value?._id ?? value ?? "").trim();
  if (!mongoose.Types.ObjectId.isValid(text)) return null;
  return new mongoose.Types.ObjectId(text);
};

export class EbfProfitDistributeRepository {
  monthBounds(month) {
    return {
      start: monthStartDay(month),
      end: monthEndDay(month),
    };
  }

  async findSavedByMonth(month) {
    return EbfProfitDistribute.findOne({
      month: String(month || "").trim(),
      ...notDeleted,
    }).lean();
  }

  async upsertDistribute(data) {
    return EbfProfitDistribute.findOneAndUpdate(
      { month: data.month },
      {
        $set: {
          month: data.month,
          profitAmount: data.profitAmount,
          employees: data.employees,
          softDelete: false,
          createdBy: data.userId,
        },
      },
      { upsert: true, new: true },
    ).lean();
  }

  async listEbfAccounts() {
    return EmployeeEBFAccountModal.find({}).lean();
  }

  async listLoanAccounts() {
    return EmployeeLoanAccountModal.find({}).lean();
  }

  /**
   * Live HR employees live in `hremployees` (not the empty `employees` collection).
   * Prefer everyone with an EmployeeEBFAccount row.
   */
  async listEmployeesForEbf(empIds = []) {
    const db = mongoose.connection.db;
    const ids = (empIds || []).map(toObjectId).filter(Boolean);
    const filter = ids.length
      ? { _id: { $in: ids } }
      : { status: { $ne: "inactive" } };

    const employees = await db
      .collection(HR_EMPLOYEES)
      .find(filter)
      .project({
        code: 1,
        firstName: 1,
        lastName: 1,
        designationId: 1,
        status: 1,
        ebfDate: 1,
      })
      .toArray();

    const designationIds = [
      ...new Set(
        employees
          .map((row) => String(row.designationId || "").trim())
          .filter(Boolean),
      ),
    ]
      .map(toObjectId)
      .filter(Boolean);

    const designations = designationIds.length
      ? await db
          .collection(HR_DESIGNATIONS)
          .find({ _id: { $in: designationIds } })
          .project({ name: 1 })
          .toArray()
      : [];
    const designationById = new Map(
      designations.map((row) => [String(row._id), row.name || ""]),
    );

    return employees
      .filter((row) => String(row.status || "active").toLowerCase() !== "inactive")
      .map((row) => {
        const first = String(row.firstName || "").trim();
        const last = String(row.lastName || "").trim();
        return {
          _id: row._id,
          employeeCode: String(row.code || "").trim(),
          employeeName: [first, last].filter(Boolean).join(" ").trim(),
          designation:
            designationById.get(String(row.designationId || "")) || "",
        };
      });
  }

  async findOpeningForDay(day) {
    const value = String(day || "").trim();
    if (!value) return null;
    return AccountOpening.findOne({
      DateStart: mongoose.trusted({ $lte: value }),
      DateEnd: mongoose.trusted({ $gte: value }),
      ...notDeleted,
    })
      .select({ DateStart: 1, DateEnd: 1, AccountsData: 1 })
      .lean();
  }

  async sumByAccountUntil(toDay, accountIds = []) {
    const ids = [
      ...new Set(
        (accountIds || [])
          .map((id) => String(id || "").trim())
          .filter(Boolean),
      ),
    ];
    if (!toDay || !ids.length) return [];

    const objectIds = ids.map(toObjectId).filter(Boolean);
    const matchValues = [...ids, ...objectIds];

    const pipeline = [
      { $match: voucherDateRange("1970-01-01", toDay) },
      { $unwind: "$VoucharData" },
      {
        $match: {
          "VoucharData.Account": { $in: matchValues },
        },
      },
      {
        $group: {
          _id: { $toString: "$VoucharData.Account" },
          Debit: { $sum: toAmountExpr("$VoucharData.Debit") },
          Credit: { $sum: toAmountExpr("$VoucharData.Credit") },
        },
      },
    ];

    return Voucher.collection.aggregate(pipeline, AGG).toArray();
  }
}
