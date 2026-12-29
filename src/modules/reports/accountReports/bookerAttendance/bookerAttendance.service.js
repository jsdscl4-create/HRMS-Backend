import {
  bookerAttendanceDefaultLimit,
  bookerAttendanceExportBatch,
} from "../../../../constants/BookerAttendance.constants.js";
import { labels } from "../../../../labels/index.js";
import { reportScopeBlocksAll } from "../../../../utils/reportScope.js";
import {
  matchesSearch,
  matchesStatus,
  pairAttendanceRows,
  sortAttendanceRows,
  sumAttendanceTotals,
} from "./bookerAttendance.builder.js";
import {
  BookerAttendanceRepository,
  textOf,
} from "./bookerAttendance.repository.js";

const repo = new BookerAttendanceRepository();

export const buildBookerAttendanceRows = async (filters = {}) => {
  if (reportScopeBlocksAll(filters)) return [];
  await repo.ensureIndexes();
  const punches = await repo.findPunches({
    startDate: filters.startDate,
    endDate: filters.endDate,
    bookerIds: filters.bookerIds || [],
  });

  const bookerIds = [
    ...new Set(
      punches
        .map((p) => textOf(p.UserId || p.orderBookerId))
        .filter(Boolean),
    ),
  ];
  const bookerNameById = await repo.findBookerNameMap(bookerIds);
  let rows = pairAttendanceRows(punches, bookerNameById);

  rows = rows.filter(
    (row) =>
      matchesStatus(row, filters.status) && matchesSearch(row, filters.search),
  );
  return sortAttendanceRows(rows);
};

const publicRow = (row) => ({
  bookerId: row.bookerId,
  bookerName: row.bookerName,
  userId: row.userId || row.bookerName,
  date: row.date,
  checkIn: row.checkIn
    ? {
        time: row.checkIn.time,
        location: row.checkIn.location,
        lat: row.checkIn.lat,
        lng: row.checkIn.lng,
      }
    : null,
  checkOut: row.checkOut
    ? {
        time: row.checkOut.time,
        location: row.checkOut.location,
        lat: row.checkOut.lat,
        lng: row.checkOut.lng,
      }
    : null,
  checkInTime: row.checkInTime,
  checkInLocation: row.checkInLocation,
  checkInLat: row.checkInLat,
  checkInLng: row.checkInLng,
  checkOutTime: row.checkOutTime,
  checkOutLocation: row.checkOutLocation,
  checkOutLat: row.checkOutLat,
  checkOutLng: row.checkOutLng,
});

export const bookerAttendanceLookupsService = async () => {
  await repo.ensureIndexes();
  const [bookers, distributors] = await Promise.all([
    repo.findBookers(),
    repo.findDistributors(),
  ]);

  const bookerToDistributors = new Map();
  for (const doc of distributors) {
    const bookerId = textOf(doc.OrderBooker);
    if (!bookerId) continue;
    const list = bookerToDistributors.get(bookerId) || [];
    list.push(String(doc._id));
    bookerToDistributors.set(bookerId, list);
  }

  return {
    distributors: distributors.map((doc) => ({
      value: String(doc._id),
      label: textOf(doc.DistrbutorName) || String(doc._id),
      code: textOf(doc.DistrbutorSystemCode),
      orderBookerId: textOf(doc.OrderBooker),
    })),
    bookers: bookers.map((doc) => {
      const id = String(doc._id);
      return {
        value: id,
        label: textOf(doc.OrderBookerName) || id,
        code: textOf(doc.code),
        distributorIds: bookerToDistributors.get(id) || [],
      };
    }),
    statuses: [
      { value: "All", label: "All" },
      { value: "Completed", label: "Completed" },
      { value: "CheckInOnly", label: "Check-In Only" },
      { value: "CheckOutOnly", label: "Check-Out Only" },
    ],
  };
};

export const bookerAttendanceService = async (filters = {}) => {
  const page = Number(filters.page) || 1;
  const limit = Number(filters.limit) || bookerAttendanceDefaultLimit;
  const rows = await buildBookerAttendanceRows(filters);
  const totals = sumAttendanceTotals(rows);
  const start = (page - 1) * limit;
  const pageRows = rows.slice(start, start + limit).map(publicRow);

  return {
    status: true,
    period: {
      startDate: filters.startDate,
      endDate: filters.endDate,
    },
    meta: {
      companyName: labels.companyName || "Pearl Dynamics",
      reportTitle:
        labels.bookerAttendanceReport || "Booker Attendance Report",
      generatedAt: new Date().toISOString(),
      startDate: filters.startDate,
      endDate: filters.endDate,
      printedBy: textOf(filters.printedBy),
    },
    rows: pageRows,
    data: pageRows,
    page,
    limit,
    total: rows.length,
    totals,
  };
};

export const bookerAttendanceExportService = async (filters, res) => {
  const { createBookerAttendanceWriter } = await import(
    "./bookerAttendance.export.js"
  );
  const rows = await buildBookerAttendanceRows(filters);
  const totals = sumAttendanceTotals(rows);
  const format = filters.format || "xlsx";

  if (format === "json") {
    res.status(200);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(
      JSON.stringify({
        rows: rows.map(publicRow),
        total: rows.length,
        totals,
        period: { startDate: filters.startDate, endDate: filters.endDate },
        meta: {
          startDate: filters.startDate,
          endDate: filters.endDate,
          printedBy: textOf(filters.printedBy),
        },
      }),
    );
    return;
  }

  const writer = createBookerAttendanceWriter(format, res, {
    startDate: filters.startDate,
    endDate: filters.endDate,
  });
  const publicRows = rows.map(publicRow);

  for (let i = 0; i < publicRows.length; i += bookerAttendanceExportBatch) {
    await writer.write(publicRows.slice(i, i + bookerAttendanceExportBatch));
  }

  await writer.end({
    total: publicRows.length,
    totals,
  });
};
