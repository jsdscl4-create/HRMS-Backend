import ExcelJS from "exceljs";
import { periodExpenseMonthLabels } from "../../../../constants/PeriodExpense.constants.js";

const FILE_NAME = "Period_Expense_Report";

const buildColumns = () => [
  { key: "accountCode", header: "Account No" },
  { key: "accountName", header: "Account Name" },
  ...periodExpenseMonthLabels.map((label, index) => ({
    key: `m${index}`,
    header: label,
    numeric: true,
    monthIndex: index,
  })),
  { key: "total", header: "Total", numeric: true },
];

const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
  json: "application/json; charset=utf-8",
};

const flattenRow = (row) => {
  const out = {
    accountCode: row.accountCode || "",
    accountName: row.accountName || "",
    total: row.total === "" || row.total == null ? "" : row.total,
  };
  const months = Array.isArray(row.months) ? row.months : [];
  for (let i = 0; i < 12; i += 1) {
    if (row.rowType === "heading") {
      out[`m${i}`] = "";
      continue;
    }
    const value = Number(months[i]) || 0;
    out[`m${i}`] = value === 0 ? "" : value;
  }
  if (row.rowType === "heading") out.total = "";
  return out;
};

const csvCell = (value) => {
  const textValue = String(value);
  return /[",\r\n]/.test(textValue)
    ? `"${textValue.replace(/"/g, '""')}"`
    : textValue;
};

const wait = (res) =>
  res.writableNeedDrain
    ? new Promise((resolve) => res.once("drain", resolve))
    : null;

const csvWriter = (res) => {
  const columns = buildColumns();
  res.write("\uFEFF");
  res.write(`${columns.map((column) => csvCell(column.header)).join(",")}\r\n`);
  const line = (row) => {
    const flat = flattenRow(row);
    return `${columns.map((column) => csvCell(flat[column.key] ?? "")).join(",")}\r\n`;
  };
  return {
    async writeMeta() {},
    async write(rows) {
      if (!rows.length) return;
      res.write(rows.map(line).join(""));
      await wait(res);
    },
    async end({ totalsRow }) {
      res.end(line(totalsRow));
    },
  };
};

const xlsxWriter = (res) => {
  const columns = buildColumns();
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: res,
    useStyles: true,
    useSharedStrings: false,
  });
  const sheet = workbook.addWorksheet("Period Expense", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.numeric ? 12 : 22,
    style: column.numeric ? { numFmt: "#,##0.00" } : {},
  }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).commit();

  return {
    async writeMeta() {},
    async write(rows) {
      for (const row of rows) {
        const flat = flattenRow(row);
        const excelRow = sheet.addRow(flat);
        if (
          row.rowType === "heading" ||
          row.rowType === "subtotal" ||
          row.rowType === "grand"
        ) {
          excelRow.font = { bold: true };
        }
        excelRow.commit();
      }
    },
    async end({ totalsRow }) {
      const flat = flattenRow(totalsRow);
      const total = sheet.addRow(flat);
      total.font = { bold: true };
      total.commit();
      sheet.commit();
      await workbook.commit();
    },
  };
};

const writers = { xlsx: xlsxWriter, csv: csvWriter };

export const createPeriodExpenseWriter = (format, res) => {
  res.status(200);
  res.setHeader("Content-Type", MIME[format]);
  if (format !== "json") {
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${FILE_NAME}.${format}"`,
    );
  }
  res.setHeader("Cache-Control", "no-store");
  return writers[format](res);
};
