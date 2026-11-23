import ExcelJS from "exceljs";
import { periodExpenseRevenueMonthLabels } from "../../../../constants/PeriodExpenseRevenue.constants.js";

const FILE_NAME = "Period_Expense_And_Revenue_Report";

const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
};

const blankMonths = () => Array.from({ length: 12 }, () => "");

const flattenPayload = (payload) => {
  const monthLabels = payload.monthLabels || periodExpenseRevenueMonthLabels;
  const rows = [];
  const pushSection = (title) => {
    rows.push({
      kind: "section",
      accountCode: title,
      accountName: "",
      department: "",
      months: blankMonths(),
      total: "",
    });
  };
  const pushHeading = (text) => {
    rows.push({
      kind: "heading",
      accountCode: text,
      accountName: "",
      department: "",
      months: blankMonths(),
      total: "",
    });
  };
  const monthVals = (months) =>
    (months || []).map((v) => {
      const n = Number(v) || 0;
      return n === 0 ? "" : n;
    });

  pushSection("REVENUE (4xxx)");
  for (const group of payload.revenueGroups || []) {
    pushHeading(`${group.code} - ${group.name}`);
    for (const acc of group.accounts || []) {
      (acc.departments || []).forEach((dept, index) => {
        rows.push({
          kind: "row",
          accountCode: index === 0 ? acc.code : "",
          accountName: index === 0 ? acc.accountName : "",
          department: dept.storeName,
          months: monthVals(dept.Months),
          total: dept.Total,
        });
      });
      rows.push({
        kind: "subtotal",
        accountCode: "",
        accountName: `${acc.accountName} - Total`,
        department: "",
        months: monthVals(acc.Months),
        total: acc.Total,
      });
    }
    rows.push({
      kind: "subtotal",
      accountCode: "",
      accountName: `${group.name} - Total`,
      department: "",
      months: monthVals(group.Months),
      total: group.Total,
    });
  }
  rows.push({
    kind: "grand",
    accountCode: "REVENUE TOTAL",
    accountName: "",
    department: "",
    months: monthVals(payload.totals?.revenueMonths),
    total: payload.totals?.revenueTotal,
  });

  pushSection("EXPENSE (5xxx) — Department (50101 / 50201 / 50301)");
  for (const group of payload.expenseDeptGroups || []) {
    pushHeading(`${group.code} - ${group.name}`);
    for (const acc of group.accounts || []) {
      (acc.departments || []).forEach((dept, index) => {
        rows.push({
          kind: "row",
          accountCode: index === 0 ? acc.code : "",
          accountName: index === 0 ? acc.accountName : "",
          department: dept.storeName,
          months: monthVals(dept.Months),
          total: dept.Total,
        });
      });
      rows.push({
        kind: "subtotal",
        accountCode: "",
        accountName: `${acc.accountName} - Total`,
        department: "",
        months: monthVals(acc.Months),
        total: acc.Total,
      });
    }
    rows.push({
      kind: "subtotal",
      accountCode: "",
      accountName: `${group.name} - Total`,
      department: "",
      months: monthVals(group.Months),
      total: group.Total,
    });
  }
  if ((payload.expenseDeptGroups || []).length) {
    rows.push({
      kind: "grand",
      accountCode: "DEPARTMENT EXPENSE TOTAL",
      accountName: "",
      department: "",
      months: monthVals(payload.totals?.expenseDeptMonths),
      total: payload.totals?.expenseDeptTotal,
    });
  }

  pushSection("EXPENSE (5xxx) — Store Wise Breakup");
  for (const group of payload.storeGroups || []) {
    pushHeading(group.storeName);
    for (const acc of group.accounts || []) {
      rows.push({
        kind: "row",
        accountCode: acc.code,
        accountName: acc.accountName,
        department: "",
        months: monthVals(acc.Months),
        total: acc.Total,
      });
    }
    rows.push({
      kind: "subtotal",
      accountCode: "",
      accountName: `${group.storeName} - Total`,
      department: "",
      months: monthVals(group.Months),
      total: group.Total,
    });
  }
  rows.push({
    kind: "grand",
    accountCode: "EXPENSE GRAND TOTAL",
    accountName: "",
    department: "",
    months: monthVals(payload.totals?.expenseGrandMonths),
    total: payload.totals?.expenseGrandTotal,
  });

  return { rows, monthLabels };
};

const columnsOf = (monthLabels) => [
  { key: "accountCode", header: "Account No" },
  { key: "accountName", header: "Account Name" },
  { key: "department", header: "Department" },
  ...monthLabels.map((label, index) => ({
    key: `m${index}`,
    header: label,
    numeric: true,
  })),
  { key: "total", header: "Total", numeric: true },
];

const flatRow = (row) => {
  const out = {
    accountCode: row.accountCode || "",
    accountName: row.accountName || "",
    department: row.department || "",
    total: row.total === "" || row.total == null ? "" : row.total,
  };
  for (let i = 0; i < 12; i += 1) {
    out[`m${i}`] = Array.isArray(row.months) ? row.months[i] ?? "" : "";
  }
  return out;
};

const csvCell = (value) => {
  const textValue = String(value);
  return /[",\r\n]/.test(textValue)
    ? `"${textValue.replace(/"/g, '""')}"`
    : textValue;
};

export const createPeriodExpenseRevenueWriter = (format, res) => {
  res.status(200);
  res.setHeader("Content-Type", MIME[format]);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${FILE_NAME}.${format}"`,
  );
  res.setHeader("Cache-Control", "no-store");

  if (format === "csv") {
    return {
      async writeMeta() {},
      async write(payload) {
        const { rows, monthLabels } = flattenPayload(payload);
        const columns = columnsOf(monthLabels);
        res.write("\uFEFF");
        res.write(
          `${columns.map((c) => csvCell(c.header)).join(",")}\r\n`,
        );
        for (const row of rows) {
          const flat = flatRow(row);
          res.write(
            `${columns.map((c) => csvCell(flat[c.key] ?? "")).join(",")}\r\n`,
          );
        }
      },
      async end() {
        res.end();
      },
    };
  }

  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: res,
    useStyles: true,
    useSharedStrings: false,
  });
  const sheet = workbook.addWorksheet("Expense And Revenue", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  return {
    async writeMeta() {},
    async write(payload) {
      const { rows, monthLabels } = flattenPayload(payload);
      const columns = columnsOf(monthLabels);
      sheet.columns = columns.map((column) => ({
        header: column.header,
        key: column.key,
        width: column.numeric ? 11 : 20,
        style: column.numeric ? { numFmt: "#,##0.00" } : {},
      }));
      sheet.getRow(1).font = { bold: true };
      sheet.getRow(1).commit();

      for (const row of rows) {
        const excelRow = sheet.addRow(flatRow(row));
        if (row.kind === "section" || row.kind === "heading" || row.kind === "grand" || row.kind === "subtotal") {
          excelRow.font = { bold: true };
        }
        excelRow.commit();
      }
      sheet.commit();
    },
    async end() {
      await workbook.commit();
    },
  };
};
