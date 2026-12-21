import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import {
  EMPLOYEE_LEDGER_TYPES,
  EmployeeLedgerRepository,
} from "./employeeLedger.repository.js";
import { rowMatchesReportStores } from "../../../../utils/reportScope.js";

const repo = new EmployeeLedgerRepository();

const dayBefore = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

const asEmployeeRows = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.values(value);
  return [];
};

const asNum = (value) => {
  const n = Number(
    typeof value === "string" ? String(value).replace(/,/g, "").trim() : value,
  );
  return Number.isFinite(n) ? n : 0;
};

/**
 * Load accounts + opening book + before/period voucher lines for one type.
 * Mirrors JS-ERP loadEmployeeTypeRaw.
 */
export const loadEmployeeTypeRaw = async (
  type,
  startDate,
  endDate,
  employeeId = "",
) => {
  const config = EMPLOYEE_LEDGER_TYPES[type];
  if (!config) return null;

  const accounts = await repo.findAccounts(type, employeeId);
  const ids = accounts.map((item) => String(item._id));
  const before = dayBefore(startDate);

  let periodStart = "1970-01-01";
  let openingStart = "";
  let openingEnd = "";
  let openingRows = [];

  if (config.openingCollection) {
    const opening = await repo.findOpeningBook(
      config.openingCollection,
      startDate,
    );
    openingStart = opening?.DateStart || "";
    openingEnd = opening?.DateEnd || "";
    if (opening?.DateStart) periodStart = opening.DateStart;

    const idSet = new Set(ids);
    openingRows = asEmployeeRows(opening?.EmployeesData)
      .map((row) => {
        const amount = asNum(row.openingBalance);
        const accountId = String(row._id || "");
        return {
          Account: accountId,
          Debit: amount > 0 ? amount : 0,
          Credit: amount < 0 ? Math.abs(amount) : 0,
          Type: "Opening",
          VoucherDate: openingStart || startDate,
          VoucherNumber: "OPENING",
          Narration: "Opening Balance",
        };
      })
      .filter(
        (row) => idSet.has(row.Account) && (row.Debit || row.Credit),
      );
  }

  const [periodLines, beforeLines] = await Promise.all([
    repo.findVoucherLines(config.field, ids, startDate, endDate, "Voucher"),
    repo.findVoucherLines(
      config.field,
      ids,
      periodStart,
      before,
      "VoucherBefore",
    ),
  ]);

  const rows = openingRows
    .concat(beforeLines || [])
    .concat(periodLines || [])
    .map((row) => ({
      ...row,
      Account: String(row.Account || ""),
      Debit: asNum(row.Debit),
      Credit: asNum(row.Credit),
    }));

  return {
    type,
    label: config.label,
    field: config.field,
    accounts,
    rows,
    openingStart,
    openingEnd,
  };
};

/**
 * Per-account opening + period running balance.
 * Mirrors JS-ERP buildEmployeeLedgers.
 */
export const buildEmployeeLedgers = (raw) => {
  if (!raw) return null;
  const { accounts, rows, type, label, field, openingStart, openingEnd } = raw;

  const ledgers = accounts
    .map((acc) => {
      const accountId = String(acc._id);
      const accountRows = rows.filter(
        (row) => String(row.Account) === accountId,
      );

      const openingDebit = money(
        accountRows
          .filter(
            (row) => row.Type === "Opening" || row.Type === "VoucherBefore",
          )
          .reduce((sum, row) => sum + asNum(row.Debit), 0),
      );
      const openingCredit = money(
        accountRows
          .filter(
            (row) => row.Type === "Opening" || row.Type === "VoucherBefore",
          )
          .reduce((sum, row) => sum + asNum(row.Credit), 0),
      );
      let balance = money(openingDebit - openingCredit);

      const transactions = accountRows
        .filter((row) => row.Type === "Voucher")
        .sort(
          (a, b) =>
            String(a.VoucherDate || "").localeCompare(
              String(b.VoucherDate || ""),
            ) ||
            String(a.VoucherNumber || "").localeCompare(
              String(b.VoucherNumber || ""),
            ),
        )
        .map((row) => {
          const debit = money(row.Debit);
          const credit = money(row.Credit);
          balance = money(balance + debit - credit);
          return {
            id: String(row.id || row._id || ""),
            date: row.VoucherDate || "",
            voucherNumber: row.VoucherNumber || "",
            voucherType: row.VoucherType || "",
            status: row.status,
            narration: row.Narration || "",
            ref: row.Ref || "",
            slip: row.Slip || "",
            chqNumber: row.ChqNumber || "",
            store: row.store || "0",
            debit,
            credit,
            balance,
          };
        });

      const periodDebit = money(
        transactions.reduce((sum, row) => sum + row.debit, 0),
      );
      const periodCredit = money(
        transactions.reduce((sum, row) => sum + row.credit, 0),
      );

      return {
        accountId,
        empId: acc.empId ? String(acc.empId) : "",
        employeeName: acc.name || "",
        accountCode: acc.AccountRef || acc.account || "",
        store: acc.Store || "0",
        type,
        label,
        field,
        openingDebit,
        openingCredit,
        openingBalance: money(openingDebit - openingCredit),
        transactions,
        totalDebit: periodDebit,
        totalCredit: periodCredit,
        closingBalance: balance,
      };
    })
    .filter(
      (ledger) =>
        ledger.openingBalance !== 0 ||
        ledger.transactions.length > 0 ||
        ledger.totalDebit !== 0 ||
        ledger.totalCredit !== 0,
    );

  return {
    type,
    label,
    field,
    openingStart,
    openingEnd,
    ledgers,
  };
};

/** Report UI types (Advance stays SubLedger-only). */
const REPORT_TYPES = ["EBF", "Loan", "BadDebt"];

export const employeeLedgerReportService = async (body = {}) => {
  const { startDate, endDate, type = "All", employeeId = "" } = body;
  if (!startDate || !endDate) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.employeeLedgerDatesRequired);
  }

  let types = [];
  if (String(type).toLowerCase() === "all") {
    types = REPORT_TYPES;
  } else if (REPORT_TYPES.includes(type)) {
    types = [type];
  } else {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.employeeLedgerInvalidType,
    );
  }

  const sections = [];
  for (const t of types) {
    const raw = await loadEmployeeTypeRaw(t, startDate, endDate, employeeId);
    if (raw && Array.isArray(body.storeIds) && body.storeIds.length) {
      raw.rows = (raw.rows || []).filter((row) =>
        rowMatchesReportStores(row.store || row.Store || "0", body),
      );
    }
    const built = buildEmployeeLedgers(raw);
    if (built) sections.push(built);
  }

  const allLedgers = sections.flatMap((section) => section.ledgers || []);

  return {
    status: true,
    startDate,
    endDate,
    type: String(type),
    sections,
    ledgers: allLedgers,
    summary: {
      employees: allLedgers.length,
      totalOpening: money(
        allLedgers.reduce((sum, row) => sum + asNum(row.openingBalance), 0),
      ),
      totalDebit: money(
        allLedgers.reduce((sum, row) => sum + asNum(row.totalDebit), 0),
      ),
      totalCredit: money(
        allLedgers.reduce((sum, row) => sum + asNum(row.totalCredit), 0),
      ),
      totalClosing: money(
        allLedgers.reduce((sum, row) => sum + asNum(row.closingBalance), 0),
      ),
    },
  };
};

export const employeeSubLedgerService = async (body = {}) => {
  const { type, startDate, endDate, employeeId = "" } = body;
  if (!type || !EMPLOYEE_LEDGER_TYPES[type]) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.employeeSubLedgerInvalidType,
    );
  }
  if (!startDate || !endDate) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.employeeLedgerDatesRequired);
  }

  const raw = await loadEmployeeTypeRaw(type, startDate, endDate, employeeId);
  return {
    accounts: (raw?.accounts || []).map((item) => ({
      _id: String(item._id),
      AccountName: item.name || "",
      empId: item.empId ? String(item.empId) : "",
      Stage: "4",
    })),
    rows: raw?.rows || [],
    openingStart: raw?.openingStart || "",
    openingEnd: raw?.openingEnd || "",
  };
};
