import ExcelJS from "exceljs";

const FILE_NAME = "Imbalance_Vouchers_Report";

export const imbalanceVouchersExportColumns = [
  { key: "voucherNumber", header: "Voucher No" },
  { key: "voucherDate", header: "Date" },
  { key: "voucherType", header: "Type" },
  { key: "storeName", header: "Store" },
  { key: "lineCount", header: "Lines", numeric: true },
  { key: "debitSum", header: "Debit Sum", numeric: true },
  { key: "creditSum", header: "Credit Sum", numeric: true },
  { key: "difference", header: "Difference", numeric: true },
];

export const createImbalanceVouchersWriter = async (res) => {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: res,
    useStyles: false,
    useSharedStrings: false,
  });
  const sheet = workbook.addWorksheet("ImbalanceVouchers");
  sheet.addRow(imbalanceVouchersExportColumns.map((c) => c.header)).commit();

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${FILE_NAME}.xlsx"`,
  );

  return {
    async write(rows = []) {
      for (const row of rows) {
        sheet
          .addRow(
            imbalanceVouchersExportColumns.map((column) => {
              const value = row[column.key];
              if (value == null) return "";
              return value;
            }),
          )
          .commit();
      }
    },
    async end() {
      await workbook.commit();
    },
  };
};
