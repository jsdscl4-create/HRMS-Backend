export const text = (value) => (value == null ? "" : String(value).trim());

export const nextTargetCode = (lastCode) => {
  if (!lastCode) return "00001";
  const current = parseInt(lastCode, 10) || 0;
  return String(current + 1).padStart(5, "0");
};

export const periodFromMonth = (month) => {
  const raw = text(month);
  const [yearText, monthText] = raw.split("-");
  const year = Number(yearText);
  const monthIndex = Number(monthText);
  const startDate = `${raw}-01`;
  const lastDay = new Date(year, monthIndex, 0).getDate();
  const endDate = `${raw}-${String(lastDay).padStart(2, "0")}`;
  return { startDate, endDate };
};

/** Product id from a TargetData line (product / Product / _id). */
export const lineProductId = (line) =>
  text(line?.product ?? line?.Product ?? line?._id);

/**
 * Returns duplicate product ids if any; empty array if unique.
 */
export const duplicateProductIds = (targetData) => {
  const list = Array.isArray(targetData) ? targetData : [];
  const seen = new Set();
  const dupes = new Set();
  for (const line of list) {
    const id = lineProductId(line);
    if (!id) continue;
    if (seen.has(id)) dupes.add(id);
    else seen.add(id);
  }
  return [...dupes];
};
