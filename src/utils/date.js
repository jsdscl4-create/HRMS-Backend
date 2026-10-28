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
