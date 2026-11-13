import ExcelJS from "exceljs";
import {
  salesDumpColumns,
  salesDumpExportFormat,
} from "../../../../constants/SalesDump.constants.js";

const DEFAULT_FILE_NAME = "Sales_Dump_Data";
const DEFAULT_SHEET_NAME = "Product Wise Summary";

const MIME = {
  [salesDumpExportFormat.xlsx]:
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  [salesDumpExportFormat.csv]: "text/csv; charset=utf-8",
  [salesDumpExportFormat.json]: "application/json; charset=utf-8",
};

const cell = (column, row) => {
  const value = row[column.key];
  if (value === null || value === undefined) return "";
  return value;
};

const csvCell = (value) => {
  const textValue = String(value);
  return /[",\r\n]/.test(textValue)
    ? `"${textValue.replace(/"/g, '""')}"`
    : textValue;
};

const wait = (res) =>
  res.writableNeedDrain ? new Promise((resolve) => res.once("drain", resolve)) : null;

const jsonWriter = (res) => {
  let first = true;
  res.write('{"rows":[');
  return {
    async write(rows) {
      if (!rows.length) return;
      const chunk = rows.map((row) => JSON.stringify(row)).join(",");
      res.write(`${first ? "" : ","}${chunk}`);
      first = false;
      await wait(res);
    },
    async end({ totals, total }) {
      res.end(`],"total":${total},"totals":${JSON.stringify(totals)}}`);
    },
  };
};

const csvWriter = (res, columns) => {
  res.write("\uFEFF");
  res.write(`${columns.map((column) => csvCell(column.header)).join(",")}\r\n`);
  const line = (row) =>
    `${columns.map((column) => csvCell(cell(column, row))).join(",")}\r\n`;
  return {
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

const xlsxWriter = (res, columns, sheetName) => {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: res,
    useStyles: true,
    useSharedStrings: false,
  });
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.numeric ? 14 : 18,
    style: column.numeric ? { numFmt: "#,##0.00" } : {},
  }));
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.commit();

  const add = (row) =>
    sheet.addRow(
      Object.fromEntries(
        columns.map((column) => [column.key, cell(column, row)]),
      ),
    ).commit();

  return {
    async write(rows) {
      for (const row of rows) add(row);
    },
    async end({ totalsRow }) {
      const total = sheet.addRow(
        Object.fromEntries(
          columns.map((column) => [column.key, cell(column, totalsRow)]),
        ),
      );
      total.font = { bold: true };
      total.commit();
      sheet.commit();
      await workbook.commit();
    },
  };
};

const writers = {
  [salesDumpExportFormat.xlsx]: xlsxWriter,
  [salesDumpExportFormat.csv]: csvWriter,
  [salesDumpExportFormat.json]: jsonWriter,
};

/** Starts the download response and returns { write(rows), end({ total, totals, totalsRow }) }. */
export const createSalesDumpWriter = (format, res, options = {}) => {
  const columns = options.columns || salesDumpColumns;
  const fileName = options.fileName || DEFAULT_FILE_NAME;
  const sheetName = options.sheetName || DEFAULT_SHEET_NAME;
  res.status(200);
  res.setHeader("Content-Type", MIME[format]);
  if (format !== salesDumpExportFormat.json) {
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${fileName}.${format}"`,
    );
  }
  res.setHeader("Cache-Control", "no-store");
  return writers[format](res, columns, sheetName);
};
