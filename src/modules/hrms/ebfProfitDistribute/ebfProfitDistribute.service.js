import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { EbfProfitDistributeRepository } from "./ebfProfitDistribute.repository.js";

const repo = new EbfProfitDistributeRepository();

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

const isMonth = (value) =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || "").trim());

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

/**
 * Employee list only for now.
 * Per-employee EBF / loan balances are not implemented yet — all shared parent
 * COA totals would look identical and wrong, so balances stay 0 until that work.
 */
export const previewEbfProfitDistributeService = async ({ month }) => {
  const key = String(month || "").trim();
  if (!isMonth(key)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.ebfProfitMonthInvalid);
  }

  const { end } = repo.monthBounds(key);
  const [ebfAccounts, loanAccounts, saved] = await Promise.all([
    repo.listEbfAccounts(),
    repo.listLoanAccounts(),
    repo.findSavedByMonth(key),
  ]);

  const ebfByEmp = new Map(
    (ebfAccounts || []).map((row) => [String(row.empId), row]),
  );
  const loanByEmp = new Map(
    (loanAccounts || []).map((row) => [String(row.empId), row]),
  );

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

    return {
      empId,
      employeeCode: emp.employeeCode || "",
      employeeName: name,
      designation,
      employee: designation ? `${name} - ${designation}` : name,
      ebfBalance: 0,
      loanBalance: 0,
      netEbf: 0,
      profit: 0,
    };
  });

  rows.sort((a, b) =>
    String(a.employeeCode).localeCompare(String(b.employeeCode), undefined, {
      numeric: true,
    }),
  );

  return {
    month: key,
    monthEnd: end,
    profitAmount: saved?.profitAmount ?? 0,
    saved: Boolean(saved),
    employees: saved?.employees?.length
      ? saved.employees.map((row) => ({
          empId: String(row.empId),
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
        }))
      : rows,
    liveEmployees: rows,
  };
};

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

  if (save) {
    await repo.upsertDistribute({
      month: preview.month,
      profitAmount: money(profitAmount),
      employees: employees.map((row) => ({
        empId: row.empId,
        employeeCode: row.employeeCode,
        employeeName: row.employeeName,
        designation: row.designation,
        ebfBalance: row.ebfBalance,
        loanBalance: row.loanBalance,
        netEbf: row.netEbf,
        profit: row.profit,
      })),
      userId,
    });
  }

  return {
    month: preview.month,
    monthEnd: preview.monthEnd,
    profitAmount: money(profitAmount),
    saved: Boolean(save),
    employees,
  };
};
