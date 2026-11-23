import {
  bookerAttendanceMarking,
  bookerAttendanceStatus,
} from "../../../../constants/BookerAttendance.constants.js";

const text = (value) => String(value ?? "").trim();

/** Sortable numeric key for HH:mm / HH:mm:ss / h:mm AM|PM strings. */
export const timeSortKey = (raw) => {
  const t = text(raw);
  if (!t) return null;
  const ampm = t.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (ampm) {
    let hour = Number(ampm[1]);
    const min = Number(ampm[2]);
    const sec = Number(ampm[3] || 0);
    const meridiem = ampm[4].toUpperCase();
    if (meridiem === "AM") {
      if (hour === 12) hour = 0;
    } else if (hour < 12) {
      hour += 12;
    }
    return hour * 3600 + min * 60 + sec;
  }
  const hms = t.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (hms) {
    return (
      Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3] || 0)
    );
  }
  const parsed = Date.parse(`1970-01-01T${t}`);
  if (!Number.isNaN(parsed)) return parsed;
  return t;
};

const compareTimeAsc = (a, b) => {
  const ka = timeSortKey(a);
  const kb = timeSortKey(b);
  if (ka == null && kb == null) return 0;
  if (ka == null) return 1;
  if (kb == null) return -1;
  if (typeof ka === "number" && typeof kb === "number") return ka - kb;
  return String(ka).localeCompare(String(kb));
};

const punchFields = (punch) => ({
  time: text(punch.time) || null,
  location: punch.location == null ? null : String(punch.location),
  lat: punch.latitude == null || punch.latitude === "" ? null : punch.latitude,
  lng:
    punch.longitude == null || punch.longitude === "" ? null : punch.longitude,
});

/**
 * Pair punches by bookerId + date.
 * Intentional: earliest check-in, latest check-out (not last-write-wins).
 */
export const pairAttendanceRows = (punches = [], bookerNameById = new Map()) => {
  const groups = new Map();

  for (const punch of punches) {
    const bookerId = text(punch.UserId || punch.orderBookerId);
    const date = text(punch.date);
    if (!bookerId || !date) continue;

    const key = `${bookerId}_${date}`;
    if (!groups.has(key)) {
      groups.set(key, {
        bookerId,
        date,
        checkIn: null,
        checkOut: null,
      });
    }
    const row = groups.get(key);
    const marking = text(punch.markingType).toLowerCase();
    const fields = punchFields(punch);

    if (marking === bookerAttendanceMarking.checkIn) {
      if (
        !row.checkIn ||
        compareTimeAsc(fields.time, row.checkIn.time) < 0
      ) {
        row.checkIn = fields;
      }
    } else if (marking === bookerAttendanceMarking.checkOut) {
      if (
        !row.checkOut ||
        compareTimeAsc(fields.time, row.checkOut.time) > 0
      ) {
        row.checkOut = fields;
      }
    }
  }

  return [...groups.values()].map((row) => {
    const bookerName =
      bookerNameById.get(row.bookerId) ||
      text(
        punches.find(
          (p) => text(p.UserId || p.orderBookerId) === row.bookerId,
        )?.bookername,
      ) ||
      row.bookerId;
    return {
      bookerId: row.bookerId,
      bookerName,
      userId: bookerName,
      date: row.date,
      checkIn: row.checkIn,
      checkOut: row.checkOut,
      checkInTime: row.checkIn?.time || null,
      checkInLocation: row.checkIn?.location || null,
      checkInLat: row.checkIn?.lat || null,
      checkInLng: row.checkIn?.lng || null,
      checkOutTime: row.checkOut?.time || null,
      checkOutLocation: row.checkOut?.location || null,
      checkOutLat: row.checkOut?.lat || null,
      checkOutLng: row.checkOut?.lng || null,
    };
  });
};

export const rowStatus = (row) => {
  const hasIn = Boolean(row.checkInTime || row.checkIn?.time);
  const hasOut = Boolean(row.checkOutTime || row.checkOut?.time);
  if (hasIn && hasOut) return bookerAttendanceStatus.completed;
  if (hasIn && !hasOut) return bookerAttendanceStatus.checkInOnly;
  if (!hasIn && hasOut) return bookerAttendanceStatus.checkOutOnly;
  return "";
};

export const matchesStatus = (row, status) => {
  const wanted = text(status) || bookerAttendanceStatus.all;
  if (wanted === bookerAttendanceStatus.all) return true;
  return rowStatus(row) === wanted;
};

export const matchesSearch = (row, search) => {
  const needle = text(search).toLowerCase();
  if (!needle) return true;
  return [
    row.bookerName,
    row.userId,
    row.date,
    row.checkInLocation,
    row.checkOutLocation,
    row.checkIn?.location,
    row.checkOut?.location,
  ].some((value) => text(value).toLowerCase().includes(needle));
};

export const sumAttendanceTotals = (rows = []) => {
  let completed = 0;
  let checkInOnly = 0;
  let checkOutOnly = 0;
  for (const row of rows) {
    const status = rowStatus(row);
    if (status === bookerAttendanceStatus.completed) completed += 1;
    else if (status === bookerAttendanceStatus.checkInOnly) checkInOnly += 1;
    else if (status === bookerAttendanceStatus.checkOutOnly) checkOutOnly += 1;
  }
  return {
    totalRecords: rows.length,
    completed,
    checkInOnly,
    checkOutOnly,
  };
};

export const sortAttendanceRows = (rows = []) =>
  [...rows].sort((a, b) => {
    const byDate = String(a.date).localeCompare(String(b.date));
    if (byDate) return byDate;
    return String(a.bookerName || "").localeCompare(
      String(b.bookerName || ""),
      undefined,
      { sensitivity: "base" },
    );
  });
