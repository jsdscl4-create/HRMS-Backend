export const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

/** Fiscal year start (July 1) for a YYYY-MM-DD day. */
export const fyJuly1FromDay = (day) => {
  const [y, m] = String(day).split("-").map(Number);
  return m >= 7 ? `${y}-07-01` : `${y - 1}-07-01`;
};

/** Add n days to a YYYY-MM-DD string (UTC). */
export const addDays = (day, n) => {
  const [y, m, d] = String(day).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

const KARACHI_TZ = "Asia/Karachi";

/** YYYY-MM-DD in Asia/Karachi. Date-only strings stay as calendar days. */
export const toKarachiYmd = (value = new Date()) => {
  if (value == null || value === "") return "";
  if (!(value instanceof Date)) {
    const text = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: KARACHI_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
};

export const karachiTodayYmd = () => toKarachiYmd(new Date());

export const rcDateBounds = (lookbackDays = 2) => {
  const max = karachiTodayYmd();
  return {
    min: addDays(max, -lookbackDays),
    max,
  };
};

export const isRcDateInRange = (value, lookbackDays = 2) => {
  const day = toKarachiYmd(value);
  if (!day) return false;
  const { min, max } = rcDateBounds(lookbackDays);
  return day >= min && day <= max;
};

export const sameKarachiDay = (left, right) => {
  const a = toKarachiYmd(left);
  const b = toKarachiYmd(right);
  return Boolean(a) && a === b;
};
