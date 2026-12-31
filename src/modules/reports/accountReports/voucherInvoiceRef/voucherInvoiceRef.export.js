import ExcelJS from "exceljs";

const FILE_NAME = "Voucher_Invoice_Ref_Report";

/** Excel / CSV / print columns — Debit is kept off the sheet on purpose. */
export const voucherInvoiceRefExportColumns = [
  { key: "id", header: "S.No", numeric: false },
  { key: "date", header: "Date", numeric: false },
  { key: "voucherNumber", header: "Voucher", numeric: false },
  { key: "voucherType", header: "Type", numeric: false },
  { key: "status", header: "Status", numeric: false },
  { key: "clientCode", header: "Client Code", numeric: false },
  { key: "clientName", header: "Client Name", numeric: false },
  { key: "clientRef2", header: "ClientRef2", numeric: false },
  { key: "ref", header: "Ref", numeric: false },
  { key: "chq", header: "Cheque", numeric: false },
  { key: "credit", header: "Credit", numeric: true },
  { key: "narration", header: "Narration", numeric: false },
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

const csvWriter = (res) => {
  res.write("\uFEFF");
  res.write(
    `${voucherInvoiceRefExportColumns.map((column) => csvCell(column.header)).join(",")}\r\n`,
  );
  const line = (row) =>
    `${voucherInvoiceRefExportColumns.map((column) => csvCell(cell(column, row))).join(",")}\r\n`;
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
  const sheet = workbook.addWorksheet("Voucher Invoice Ref", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = voucherInvoiceRefExportColumns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.numeric ? 14 : 18,
    style: column.numeric ? { numFmt: "#,##0.00" } : {},
  }));
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.commit();

  const add = (row) =>
    sheet
      .addRow(
        Object.fromEntries(
          voucherInvoiceRefExportColumns.map((column) => [
            column.key,
            cell(column, row),
          ]),
        ),
      )
      .commit();

  return {
    async write(rows) {
      for (const row of rows) add(row);
    },
    async end({ totalsRow }) {
      const total = sheet.addRow(
        Object.fromEntries(
          voucherInvoiceRefExportColumns.map((column) => [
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

export const createVoucherInvoiceRefWriter = (format, res) => {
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
