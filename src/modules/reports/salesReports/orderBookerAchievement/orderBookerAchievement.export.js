import ExcelJS from "exceljs";

const FILE_NAME = "Order_Booker_Achievement";

export const orderBookerAchievementExportColumns = [
  { key: "id", header: "#" },
  { key: "OrderBooker", header: "Order Booker" },
  { key: "ZSM", header: "ZSM" },
  { key: "Zone", header: "Zone" },
  { key: "Region", header: "Region" },
  { key: "SKUCode", header: "SKU Code" },
  { key: "SKU", header: "SKU" },
  { key: "Target", header: "Target", numeric: true },
  { key: "SalesBox", header: "Sales", numeric: true },
  { key: "OrderBox", header: "Order", numeric: true },
  { key: "DCBox", header: "DC", numeric: true },
  { key: "RemainOrders", header: "RemainOrders", numeric: true },
  { key: "NetSales", header: "Net Sales", numeric: true },
  { key: "SalesAchievement", header: "Sale%", numeric: true },
  { key: "OrderAchievement", header: "Order%", numeric: true },
  { key: "DCAchievement", header: "DC%", numeric: true },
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
    `${orderBookerAchievementExportColumns.map((column) => csvCell(column.header)).join(",")}\r\n`,
  );
  const line = (row) =>
    `${orderBookerAchievementExportColumns.map((column) => csvCell(cell(column, row))).join(",")}\r\n`;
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
  const sheet = workbook.addWorksheet("Order Booker Achievement", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = orderBookerAchievementExportColumns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.numeric ? 12 : 16,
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
              orderBookerAchievementExportColumns.map((column) => [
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
          orderBookerAchievementExportColumns.map((column) => [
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

export const createOrderBookerAchievementWriter = (format, res) => {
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
