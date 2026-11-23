import ExcelJS from "exceljs";

const FILE_NAME = "Booker_Attendance_Report";

export const bookerAttendanceExportColumns = [
  { key: "userId", header: "User ID" },
  { key: "date", header: "Date" },
  { key: "checkInTime", header: "Check-In Time" },
  { key: "checkInLocation", header: "Check-In Location (Full Address)" },
  { key: "checkInLat", header: "Check-In Latitude" },
  { key: "checkInLng", header: "Check-In Longitude" },
  { key: "checkOutTime", header: "Check-Out Time" },
  { key: "checkOutLocation", header: "Check-Out Location (Full Address)" },
  { key: "checkOutLat", header: "Check-Out Latitude" },
  { key: "checkOutLng", header: "Check-Out Longitude" },
];

const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
};

const flatRow = (row) => ({
  userId: row.userId || row.bookerName || "",
  date: row.date || "",
  checkInTime: row.checkIn?.time || row.checkInTime || "",
  checkInLocation: row.checkIn?.location || row.checkInLocation || "",
  checkInLat: row.checkIn?.lat ?? row.checkInLat ?? "",
  checkInLng: row.checkIn?.lng ?? row.checkInLng ?? "",
  checkOutTime: row.checkOut?.time || row.checkOutTime || "",
  checkOutLocation: row.checkOut?.location || row.checkOutLocation || "",
  checkOutLat: row.checkOut?.lat ?? row.checkOutLat ?? "",
  checkOutLng: row.checkOut?.lng ?? row.checkOutLng ?? "",
});

const csvCell = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const textValue = String(value);
  return /[",\r\n]/.test(textValue)
    ? `"${textValue.replace(/"/g, '""')}"`
    : textValue;
};

const wait = (res) =>
  res.writableNeedDrain
    ? new Promise((resolve) => res.once("drain", resolve))
    : null;

const setDownloadHeaders = (res, format) => {
  const ext = format === "csv" ? "csv" : "xlsx";
  res.status(200);
  res.setHeader("Content-Type", MIME[format] || MIME.xlsx);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${FILE_NAME}.${ext}"`,
  );
  res.setHeader("Cache-Control", "no-store");
};

export const createBookerAttendanceWriter = (format, res, meta = {}) => {
  setDownloadHeaders(res, format);

  if (format === "csv") {
    res.write("\uFEFF");
    if (meta.startDate || meta.endDate) {
      res.write(
        csvCell(`Period: ${meta.startDate || ""} to ${meta.endDate || ""}`),
      );
      res.write("\r\n");
    }
    res.write(
      `${bookerAttendanceExportColumns.map((c) => csvCell(c.header)).join(",")}\r\n`,
    );
    return {
      async write(rows) {
        if (!rows.length) return;
        const lines = rows.map((row) => {
          const flat = flatRow(row);
          return bookerAttendanceExportColumns
            .map((col) => csvCell(flat[col.key]))
            .join(",");
        });
        res.write(`${lines.join("\r\n")}\r\n`);
        await wait(res);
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
  const sheet = workbook.addWorksheet("Attendance", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  if (meta.startDate || meta.endDate) {
    const metaRow = sheet.addRow([
      `Period: ${meta.startDate || ""} to ${meta.endDate || ""}`,
    ]);
    metaRow.font = { italic: true };
    metaRow.commit();
  }
  sheet.columns = bookerAttendanceExportColumns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.key.includes("Location") ? 40 : 16,
  }));
  sheet.getRow(sheet.rowCount).font = { bold: true };
  sheet.getRow(sheet.rowCount).commit();

  return {
    async write(rows) {
      for (const row of rows) {
        sheet.addRow(flatRow(row)).commit();
      }
      await wait(res);
    },
    async end() {
      await workbook.commit();
    },
  };
};
