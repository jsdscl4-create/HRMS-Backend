/** Calendar date helpers — no UTC / toISOString shift. */

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const isYmd = (value) => DAY.test(String(value || "").trim());

export const parseYmd = (value) => {
  const text = String(value || "").trim();
  if (!DAY.test(text)) return null;
  const [y, m, d] = text.split("-").map(Number);
  return { y, m, d };
};

export const formatYmd = ({ y, m, d }) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Normalize any date-ish value to YYYY-MM-DD (Date BSON or string). */
export const toYmd = (value) => {
  if (value == null || value === "") return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatYmd({
      y: value.getUTCFullYear(),
      m: value.getUTCMonth() + 1,
      d: value.getUTCDate(),
    });
  }
  const text = String(value).trim();
  if (DAY.test(text)) return text;
  const slice = text.slice(0, 10);
  return DAY.test(slice) ? slice : "";
};

/** Inclusive UTC day bounds for BSON Date field filters. */
export const utcDayStart = (ymd) => {
  const day = toYmd(ymd);
  return day ? new Date(`${day}T00:00:00.000Z`) : null;
};

export const utcDayEnd = (ymd) => {
  const day = toYmd(ymd);
  return day ? new Date(`${day}T23:59:59.999Z`) : null;
};

/**
 * VoucherDate → YYYY-MM-DD (same approach as General Ledger).
 * Works for Date BSON and string days. Avoid $dateToString (tz data).
 */
export const voucherDateKeyExpr = {
  $substrBytes: [{ $toString: { $ifNull: ["$VoucherDate", ""] } }, 0, 10],
};

/** Exact inclusive day filter after normalizing VoucherDate. */
export const matchVoucherDateDayStages = (fromDay, toDay) => [
  { $addFields: { _voucherDay: voucherDateKeyExpr } },
  {
    $match: {
      _voucherDay: { $gte: String(toYmd(fromDay) || fromDay), $lte: String(toYmd(toDay) || toDay) },
    },
  },
];

/**
 * Optional index-friendly prefilter: broad Date range around the FY,
 * then callers still apply matchVoucherDateDayStages for exact days.
 */
export const voucherDatePrefilter = (fromDay, toDay) => {
  const from = utcDayStart(fromDay);
  const to = utcDayEnd(toDay);
  if (!from || !to) return {};
  return { VoucherDate: { $gte: from, $lte: to } };
};

/** Add N calendar years, preserving month/day (clamps Feb 29 → Feb 28). */
export const addCalendarYears = (ymd, years = 1) => {
  const parts = parseYmd(toYmd(ymd) || ymd);
  if (!parts) return "";
  const targetY = parts.y + Number(years || 0);
  const maxDay = new Date(targetY, parts.m, 0).getDate();
  const d = Math.min(parts.d, maxDay);
  return formatYmd({ y: targetY, m: parts.m, d });
};

export const nextYearRange = (oldStartDate, oldEndDate) => ({
  newStartDate: addCalendarYears(oldStartDate, 1),
  newEndDate: addCalendarYears(oldEndDate, 1),
});

export const pickStoreId = (...candidates) => {
  for (const value of candidates) {
    if (value == null) continue;
    const text = String(value).trim();
    if (!text || text === "0" || text === "null" || text === "undefined") {
      continue;
    }
    return text;
  }
  return "0";
};
