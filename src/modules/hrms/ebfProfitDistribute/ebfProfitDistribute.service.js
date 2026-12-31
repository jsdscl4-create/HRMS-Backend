import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { writeActivityLog } from "../../../utils/activityLog.js";
import { resolveAdminAccountId } from "../../../utils/administrativeAccounts.js";
import { assertVoucherLinesHaveAccounts } from "../../../utils/assertAdminVoucherAccounts.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { idHex as idOf } from "../../../utils/objectId.js";
import {
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../utils/voucherCode.js";
import { EbfProfitDistributeRepository } from "./ebfProfitDistribute.repository.js";

const repo = new EbfProfitDistributeRepository();

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

const isMonth = (value) =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || "").trim());

const toObjectId = (value) => {
  const text = String(value?._id ?? value ?? "").trim();
  if (!mongoose.Types.ObjectId.isValid(text)) return null;
  return new mongoose.Types.ObjectId(text);
};

const distributeProfits = (rows, profitAmount) => {
  const amount = money(profitAmount);
  const positive = rows.filter((row) => Number(row.netEbf) > 0);
  const totalNet = positive.reduce((sum, row) => sum + Number(row.netEbf), 0);
  if (!amount || totalNet <= 0) {
    return rows.map((row) => ({ ...row, profit: 0 }));
  }

  let allocated = 0;
  const withProfit = rows.map((row) => {
    if (Number(row.netEbf) <= 0) return { ...row, profit: 0 };
    const share = money((Number(row.netEbf) / totalNet) * amount);
    allocated = money(allocated + share);
    return { ...row, profit: share };
  });

  const residue = money(amount - allocated);
  if (residue !== 0) {
    let target = null;
    for (const row of withProfit) {
      if (Number(row.netEbf) <= 0) continue;
      if (!target || Number(row.netEbf) > Number(target.netEbf)) target = row;
    }
    if (target) target.profit = money(target.profit + residue);
  }

  return withProfit;
};

const openingMapFromDoc = (opening) => {
  const map = new Map();
  const rows = Array.isArray(opening?.EmployeesData)
    ? opening.EmployeesData
    : opening?.EmployeesData && typeof opening.EmployeesData === "object"
      ? Object.values(opening.EmployeesData)
      : [];
  for (const row of rows) {
    const id = String(row?._id || "").trim();
    if (!id) continue;
    map.set(id, money(row.openingBalance));
  }
  return map;
};

const totalsMap = (rows = []) => {
  const map = new Map();
  for (const row of rows) {
    map.set(String(row._id), {
      Debit: money(row.Debit),
      Credit: money(row.Credit),
    });
  }
  return map;
};

const assertMonthOpen = async (voucherDate, userId) => {
  const closeMonths = await repo.findUserCloseMonths(userId);
  if (isMonthClosed(voucherDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }
};

/** Month-end calendar day as UTC Date (YYYY-MM-DD → midnight UTC). */
const monthEndDate = (monthEndDay) => {
  const day = String(monthEndDay || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.ebfProfitMonthInvalid);
  }
  return new Date(`${day}T00:00:00.000Z`);
};

/**
 * One JV for the month:
 * Dr EBF Profit Exp (total) / Cr EBF Payable per employee (tagged EBF).
 */
const buildProfitVoucherLines = ({
  employees,
  ebfProfitExpId,
  ebfPayableId,
  month,
}) => {
  const withProfit = (employees || []).filter((row) => money(row.profit) > 0);
  if (!withProfit.length) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.ebfProfitNoShare);
  }
  const missingAccount = withProfit.find((row) => !row.ebfEmpAccountId);
  if (missingAccount) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.ebfProfitEmployeeAccountMissing,
    );
  }
  const creditRows = withProfit;
  const total = money(
    creditRows.reduce((sum, row) => sum + money(row.profit), 0),
  );
  if (!(total > 0)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.ebfProfitNoShare);
  }

  const expenseOid = toObjectId(ebfProfitExpId);
  const payableOid = toObjectId(ebfPayableId);
  if (!expenseOid || !payableOid) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.ebfProfitExpRequired,
    );
  }

  const lines = [
    {
      Account: expenseOid,
      Debit: total,
      Credit: 0,
      Narration: `EBF Profit Expense ${month}`,
    },
  ];

  for (const row of creditRows) {
    const ebfOid = toObjectId(row.ebfEmpAccountId);
    lines.push({
      Account: payableOid,
      Debit: 0,
      Credit: money(row.profit),
      EBF: ebfOid || row.ebfEmpAccountId,
      Narration: `${row.employeeName || row.employee || ""}`.trim() || "EBF",
    });
  }

  return { lines, total };
};

/**
 * Live preview: employees + per-employee EBF/loan from voucher lines
 * (VoucharData.EBF / VoucharData.Loan) up to month-end, plus openings if any.
 */
export const previewEbfProfitDistributeService = async ({ month }) => {
  const key = String(month || "").trim();
  if (!isMonth(key)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.ebfProfitMonthInvalid);
  }

  const { end } = repo.monthBounds(key);
  const [ebfAccounts, loanAccounts, saved, ebfOpening, loanOpening] =
    await Promise.all([
      repo.listEbfAccounts(),
      repo.listLoanAccounts(),
      repo.findSavedByMonth(key),
      repo.findEmployeeOpening("EBF-Opening", end),
      repo.findEmployeeOpening("Loan-Opening", end),
    ]);

  const ebfByEmp = new Map(
    (ebfAccounts || []).map((row) => [String(row.empId), row]),
  );
  const loanByEmp = new Map(
    (loanAccounts || []).map((row) => [String(row.empId), row]),
  );

  const ebfAccountIds = (ebfAccounts || [])
    .map((row) => String(row._id || "").trim())
    .filter(Boolean);
  const loanAccountIds = (loanAccounts || [])
    .map((row) => String(row._id || "").trim())
    .filter(Boolean);

  const ebfFrom = String(ebfOpening?.DateStart || "1970-01-01").trim();
  const loanFrom = String(loanOpening?.DateStart || "1970-01-01").trim();

  const [ebfTotals, loanTotals] = await Promise.all([
    repo.sumByEmployeeFieldUntil(end, "EBF", ebfAccountIds, ebfFrom),
    repo.sumByEmployeeFieldUntil(end, "Loan", loanAccountIds, loanFrom),
  ]);

  const ebfVoucherByAcc = totalsMap(ebfTotals);
  const loanVoucherByAcc = totalsMap(loanTotals);
  const ebfOpeningByAcc = openingMapFromDoc(ebfOpening);
  const loanOpeningByAcc = openingMapFromDoc(loanOpening);

  const empIds = [
    ...new Set(
      [...(ebfAccounts || []), ...(loanAccounts || [])]
        .map((row) => row.empId)
        .filter(Boolean),
    ),
  ];

  const employees = await repo.listEmployeesForEbf(empIds);

  const rows = (employees || []).map((emp) => {
    const empId = String(emp._id);
    const ebfAcc = ebfByEmp.get(empId);
    const loanAcc = loanByEmp.get(empId);
    const name = emp.employeeName || ebfAcc?.name || loanAcc?.name || "";
    const designation = emp.designation || "";

    const ebfAccId = ebfAcc?._id ? String(ebfAcc._id) : "";
    const loanAccId = loanAcc?._id ? String(loanAcc._id) : "";
    const ebfMov = ebfVoucherByAcc.get(ebfAccId) || { Debit: 0, Credit: 0 };
    const loanMov = loanVoucherByAcc.get(loanAccId) || { Debit: 0, Credit: 0 };

    // EBF payable: credit increases balance owed to employee.
    const ebfBalance = money(
      Math.max(
        0,
        (ebfOpeningByAcc.get(ebfAccId) || 0) + ebfMov.Credit - ebfMov.Debit,
      ),
    );
    // Loan asset: debit increases outstanding; ignore credit-only (no opening/disbursement).
    const loanBalance = money(
      Math.max(
        0,
        (loanOpeningByAcc.get(loanAccId) || 0) + loanMov.Debit - loanMov.Credit,
      ),
    );
    const netEbf = money(ebfBalance - loanBalance);

    return {
      empId,
      ebfEmpAccountId: ebfAccId,
      employeeCode: emp.employeeCode || "",
      employeeName: name,
      designation,
      employee: designation ? `${name} - ${designation}` : name,
      ebfBalance,
      loanBalance,
      netEbf,
      profit: 0,
    };
  });

  rows.sort((a, b) =>
    String(a.employeeCode).localeCompare(String(b.employeeCode), undefined, {
      numeric: true,
    }),
  );

  const mapSaved = (row) => ({
    empId: String(row.empId),
    ebfEmpAccountId: String(row.ebfEmpAccountId || ""),
    employeeCode: row.employeeCode || "",
    employeeName: row.employeeName || "",
    designation: row.designation || "",
    employee: row.designation
      ? `${row.employeeName} - ${row.designation}`
      : row.employeeName || "",
    ebfBalance: money(row.ebfBalance),
    loanBalance: money(row.loanBalance),
    netEbf: money(row.netEbf),
    profit: money(row.profit),
  });

  // Keep live ebfEmpAccountId when replaying a saved snapshot.
  const liveByEmp = new Map(rows.map((row) => [row.empId, row]));
  const savedEmployees = Array.isArray(saved?.employees)
    ? saved.employees.map((row) => {
        const mapped = mapSaved(row);
        const live = liveByEmp.get(mapped.empId);
        if (live?.ebfEmpAccountId && !mapped.ebfEmpAccountId) {
          mapped.ebfEmpAccountId = live.ebfEmpAccountId;
        }
        return mapped;
      })
    : [];

  const voucherId = idOf(saved?.voucher) || idOf(saved?.voucher?._id) || "";
  const voucherNumber =
    (saved?.voucher && typeof saved.voucher === "object"
      ? saved.voucher.VoucherNumber
      : "") || "";

  return {
    month: key,
    monthEnd: end,
    profitAmount: saved?.profitAmount ?? 0,
    saved: Boolean(saved),
    voucherId,
    voucherNumber,
    employees: savedEmployees.length ? savedEmployees : rows,
    liveEmployees: rows,
  };
};

/** Save month profit split only — JV is created via createJv. */
export const divideEbfProfitDistributeService = async ({
  month,
  profitAmount,
  userId,
  save = true,
}) => {
  const preview = await previewEbfProfitDistributeService({ month });
  const source = preview.liveEmployees?.length
    ? preview.liveEmployees
    : preview.employees;
  const employees = distributeProfits(source, profitAmount);
  const amount = money(profitAmount);

  if (!save) {
    return {
      month: preview.month,
      monthEnd: preview.monthEnd,
      profitAmount: amount,
      saved: false,
      voucherId: preview.voucherId || "",
      voucherNumber: preview.voucherNumber || "",
      employees,
    };
  }

  if (preview.voucherId) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      labels.ebfProfitJvAlreadyExists,
    );
  }

  // No JV yet — allow profit update / re-divide, then Create JV.
  const upsertPayload = {
    month: preview.month,
    profitAmount: amount,
    employees: employees.map((row) => ({
      empId: row.empId,
      ebfEmpAccountId: toObjectId(row.ebfEmpAccountId),
      employeeCode: row.employeeCode,
      employeeName: row.employeeName,
      designation: row.designation,
      ebfBalance: row.ebfBalance,
      loanBalance: row.loanBalance,
      netEbf: row.netEbf,
      profit: row.profit,
    })),
    userId,
  };
  if (preview.voucherId) {
    upsertPayload.voucher = toObjectId(preview.voucherId);
  }
  const saved = await repo.upsertDistribute(upsertPayload);

  await writeActivityLog({
    userId,
    action: "create",
    page: "EBFProfitDistribute",
    refNumber: preview.month,
    responseStatus: 200,
    payload: { month: preview.month, profitAmount: amount },
  });

  return {
    month: preview.month,
    monthEnd: preview.monthEnd,
    profitAmount: amount,
    saved: true,
    voucherId: idOf(saved?.voucher) || preview.voucherId || "",
    voucherNumber: preview.voucherNumber || "",
    employees,
  };
};

/** One month-end JV — blocked if already created for this month. */
export const createEbfProfitJvService = async ({ month, userId }) => {
  const key = String(month || "").trim();
  if (!isMonth(key)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.ebfProfitMonthInvalid);
  }

  const saved = await repo.findSavedByMonth(key);
  if (!saved || !(money(saved.profitAmount) > 0)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.ebfProfitNotSaved);
  }

  const existingVoucherId = idOf(saved.voucher) || idOf(saved.voucher?._id);
  if (existingVoucherId) {
    const existing = await repo.findVoucherById(existingVoucherId);
    if (existing && String(existing.VoucherType) === "JV") {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.ebfProfitJvAlreadyExists,
      );
    }
  }

  const { end } = repo.monthBounds(key);
  const ebfAccounts = await repo.listEbfAccounts();
  const ebfByEmp = new Map(
    (ebfAccounts || []).map((row) => [String(row.empId), row]),
  );

  const employees = (Array.isArray(saved.employees) ? saved.employees : []).map(
    (row) => {
      const empId = String(row.empId || "");
      const ebfAcc = ebfByEmp.get(empId);
      return {
        empId,
        ebfEmpAccountId:
          idOf(row.ebfEmpAccountId) ||
          (ebfAcc?._id ? String(ebfAcc._id) : ""),
        employeeCode: row.employeeCode || "",
        employeeName: row.employeeName || "",
        designation: row.designation || "",
        employee: row.designation
          ? `${row.employeeName} - ${row.designation}`
          : row.employeeName || "",
        ebfBalance: money(row.ebfBalance),
        loanBalance: money(row.loanBalance),
        netEbf: money(row.netEbf),
        profit: money(row.profit),
      };
    },
  );

  const admin = await repo.findAdministrative();
  const ebfProfitExpId = resolveAdminAccountId(admin, "ebfProfitExp");
  const ebfPayableId = resolveAdminAccountId(admin, "ebfAccount");
  if (!ebfProfitExpId) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.ebfProfitExpRequired);
  }
  if (!ebfPayableId) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.ebfPayableRequired);
  }

  const voucherDate = monthEndDate(end);
  await assertMonthOpen(voucherDate, userId);

  const { lines, total } = buildProfitVoucherLines({
    employees,
    ebfProfitExpId,
    ebfPayableId,
    month: key,
  });
  assertVoucherLinesHaveAccounts(lines);

  const session = await mongoose.startSession();
  let voucherId = "";
  let voucherNumber = "";

  try {
    await session.withTransaction(async () => {
      // Re-check inside txn to block concurrent duplicate JV.
      const fresh = await repo.findSavedByMonthSession(key, session);
      const linked = idOf(fresh?.voucher);
      if (linked) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          labels.ebfProfitJvAlreadyExists,
        );
      }

      const prefix = getReceiptMonthPrefix("JV", voucherDate);
      const lastNumber = await repo.findLastJvNumberForMonth(prefix, session);
      voucherNumber = getNextReceiptVoucherNumber(
        "JV",
        voucherDate,
        lastNumber,
      );

      const created = await repo.createVoucher(
        {
          VoucherType: "JV",
          VoucherNumber: voucherNumber,
          VoucherDate: voucherDate,
          Cheque: "",
          Remarks: `EBF Profit Distribute ${key}`,
          Ref: key,
          status: true,
          VoucharData: lines,
          TotalDebit: total,
          TotalCredit: total,
          invoiceData: [],
          createdBy: userId,
        },
        session,
      );
      voucherId = String(created._id);

      await repo.upsertDistribute({
        month: key,
        profitAmount: money(saved.profitAmount),
        employees: saved.employees,
        voucher: created._id,
        userId,
        session,
      });

      await writeActivityLog(
        {
          userId,
          action: "create",
          page: "EBFProfitDistribute",
          refNumber: voucherNumber,
          responseStatus: 200,
          payload: { month: key, voucherId, voucherNumber },
        },
        session,
      );
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.ebfProfitJvAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }

  return {
    month: key,
    monthEnd: end,
    profitAmount: money(saved.profitAmount),
    saved: true,
    voucherId,
    voucherNumber,
    employees,
  };
};
