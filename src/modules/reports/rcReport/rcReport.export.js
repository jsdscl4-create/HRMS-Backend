import ExcelJS from "exceljs";

const FILE_NAME = "RC_Report";

export const rcReportExportColumns = [
  { key: "id", header: "#" },
  { key: "date", header: "Date" },
  { key: "invoice", header: "Invoice" },
  { key: "SalesFlowRef", header: "SalesFlowRef" },
  { key: "code", header: "SKU Code" },
  { key: "productName", header: "Product" },
  { key: "Hscode", header: "Hscode" },
  { key: "carton", header: "Qty In Cartons", numeric: true },
  { key: "Box", header: "Qty In Box", numeric: true },
  { key: "vendor", header: "Vendor" },
  { key: "Location", header: "Location" },
  { key: "Store", header: "Department" },
  { key: "status", header: "Status" },
];

const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
  json: "application/json; charset=utf-8",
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
  res.writableNeedDrain
    ? new Promise((resolve) => res.once("drain", resolve))
    : null;

const jsonWriter = (res) => {
  let first = true;
  res.write('{"rows":[');
  return {
    async write(rows) {
      if (!rows.length) return;
      res.write(
        `${first ? "" : ","}${rows.map((row) => JSON.stringify(row)).join(",")}`,
      );
      first = false;
      await wait(res);
    },
    async end({ totals, total }) {
      res.end(`],"total":${total},"totals":${JSON.stringify(totals)}}`);
    },
  };
};

const csvWriter = (res) => {
  res.write("\uFEFF");
  res.write(
    `${rcReportExportColumns.map((column) => csvCell(column.header)).join(",")}\r\n`,
  );
  const line = (row) =>
    `${rcReportExportColumns.map((column) => csvCell(cell(column, row))).join(",")}\r\n`;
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

const xlsxWriter = (res) => {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: res,
    useStyles: true,
    useSharedStrings: false,
  });
  const sheet = workbook.addWorksheet("RC Report", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = rcReportExportColumns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.numeric ? 14 : 18,
    style: column.numeric ? { numFmt: "#,##0.00" } : {},
  }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).commit();

  return {
    async write(rows) {
      for (const row of rows) {
        sheet
          .addRow(
            Object.fromEntries(
              rcReportExportColumns.map((column) => [
                column.key,
                cell(column, row),
              ]),
            ),
          )
          .commit();
      }
    },
    async end({ totalsRow }) {
      const total = sheet.addRow(
        Object.fromEntries(
          rcReportExportColumns.map((column) => [
            column.key,
            cell(column, totalsRow),
          ]),
        ),
      );
      total.font = { bold: true };
      total.commit();
      sheet.commit();
      await workbook.commit();
    },
  };
};

const writers = { xlsx: xlsxWriter, csv: csvWriter, json: jsonWriter };

export const createRcReportWriter = (format, res) => {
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
