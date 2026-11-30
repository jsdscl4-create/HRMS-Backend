import mongoose from "mongoose";
import EmployeeEBFAccountModal from "../../../model/employeeEbfAccount.model.js";
import EmployeeLoanAccountModal from "../../../model/employeeLoanAccount.model.js";
import UserModel from "../../../model/user.model.js";
import { Voucher } from "../../../model/voucher.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";
import { AdministrativeRepository } from "../../setups/accountSetups/administrative/administrative.repository.js";
import { AccountOpening } from "../../setups/openings/accountOpening/accountOpening.model.js";
import { voucherDateRange } from "../../reports/accountReports/clientLedger/clientLedger.repository.js";
import EbfProfitDistribute from "./ebfProfitDistribute.model.js";

const administrativeRepository = new AdministrativeRepository();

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
    })
      .populate("voucher", "VoucherNumber VoucherType VoucherDate status")
      .lean();
  }

  async findSavedByMonthSession(month, session) {
    return EbfProfitDistribute.findOne({
      month: String(month || "").trim(),
      softDelete: { $ne: true },
    })
      .session(session ?? null)
      .lean();
  }

  async upsertDistribute(data) {
    const $set = {
      month: data.month,
      profitAmount: data.profitAmount,
      employees: data.employees,
      softDelete: false,
      createdBy: data.userId,
    };
    if (data.voucher !== undefined) {
      $set.voucher = data.voucher || null;
    }
    const options = { upsert: true, new: true };
    if (data.session) options.session = data.session;
    return EbfProfitDistribute.findOneAndUpdate(
      { month: data.month },
      { $set },
      options,
    ).lean();
  }

  async findAdministrative() {
    return administrativeRepository.findOne();
  }

  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
  }

  async findLastJvNumberForMonth(prefix, session) {
    const last = await Voucher.findOne(
      {
        VoucherType: "JV",
        VoucherNumber: mongoose.trusted({
          $regex: `^${prefix}`,
        }),
      },
      { VoucherNumber: 1 },
    )
      .sort({ VoucherNumber: -1 })
      .session(session ?? null)
      .lean();
    return last?.VoucherNumber;
  }

  async findVoucherById(_id, session) {
    if (!_id) return null;
    return Voucher.findById(_id).session(session ?? null);
  }

  async createVoucher(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  async updateVoucherById(_id, data, session) {
    return Voucher.findByIdAndUpdate(_id, data, {
      new: true,
      session,
      runValidators: true,
    });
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

  async findEmployeeOpening(collectionName, day) {
    const value = String(day || "").trim();
    const name = String(collectionName || "").trim();
    if (!value || !name) return null;
    return mongoose.connection.db.collection(name).findOne({
      DateStart: { $lte: value },
      DateEnd: { $gte: value },
      softDelete: { $ne: true },
    });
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

  /**
   * Per-employee EBF / Loan lines are tagged on voucher rows via
   * VoucharData.EBF / VoucharData.Loan (= EmployeeEBFAccount / EmployeeLoanAccount _id).
   * When an opening exists, pass fromDay = opening.DateStart to avoid double-count.
   */
  async sumByEmployeeFieldUntil(
    toDay,
    field,
    employeeAccountIds = [],
    fromDay = "1970-01-01",
  ) {
    const key = String(field || "").trim();
    const ids = [
      ...new Set(
        (employeeAccountIds || [])
          .map((id) => String(id || "").trim())
          .filter(Boolean),
      ),
    ];
    if (!toDay || !key || !ids.length) return [];

    const objectIds = ids.map(toObjectId).filter(Boolean);
    const matchValues = [...ids, ...objectIds];
    const start = String(fromDay || "1970-01-01").trim() || "1970-01-01";

    const pipeline = [
      {
        $match: {
          ...voucherDateRange(start, toDay),
          status: { $in: ["Post", true, "true"] },
        },
      },
      { $unwind: "$VoucharData" },
      {
        $match: {
          [`VoucharData.${key}`]: { $in: matchValues },
        },
      },
      {
        $group: {
          _id: { $toString: `$VoucharData.${key}` },
          Debit: { $sum: toAmountExpr("$VoucharData.Debit") },
          Credit: { $sum: toAmountExpr("$VoucharData.Credit") },
        },
      },
    ];

    return Voucher.collection.aggregate(pipeline, AGG).toArray();
  }
}
