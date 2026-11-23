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

/** Add N calendar years, preserving month/day (clamps Feb 29 → Feb 28). */
export const addCalendarYears = (ymd, years = 1) => {
  const parts = parseYmd(ymd);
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
