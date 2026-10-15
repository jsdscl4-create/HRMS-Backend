// PurchaseInvoiceDate / VoucherDate se year-month nikaalo
export const getYearMonth = (dateStr) => {
  const d = new Date(dateStr);
  if (!Number.isFinite(d.getTime())) return null;
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};

const pad2 = (n) => String(n).padStart(2, "0");

// userCloseMonth entry → { year, month } (common shapes support)
export const normalizeCloseEntry = (entry) => {
  if (entry == null) return null;

  if (typeof entry === "string") {
    const value = entry.trim();
    // "2026-10" | "2026-10-01"
    let m = value.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
    if (m) return { year: Number(m[1]), month: Number(m[2]) };
    // "10-2026" | "10/2026"
    m = value.match(/^(\d{1,2})[-/](\d{4})$/);
    if (m) return { year: Number(m[2]), month: Number(m[1]) };
    const d = new Date(value);
    if (Number.isFinite(d.getTime())) {
      return { year: d.getFullYear(), month: d.getMonth() + 1 };
    }
    return null;
  }

  if (typeof entry === "object") {
    const year = Number(entry.year ?? entry.Year ?? entry.y);
    const month = Number(entry.month ?? entry.Month ?? entry.m);
    if (Number.isFinite(year) && Number.isFinite(month) && month >= 1 && month <= 12) {
      return { year, month };
    }
    const nested = entry.date ?? entry.Date ?? entry.monthYear ?? entry.MonthYear;
    if (nested) return normalizeCloseEntry(nested);
  }

  return null;
};

export const isMonthClosed = (dateStr, closeMonths = []) => {
  const target = getYearMonth(dateStr);
  if (!target) return false;

  return closeMonths.some((entry) => {
    const closed = normalizeCloseEntry(entry);
    if (!closed) return false;
    return closed.year === target.year && closed.month === target.month;
  });
};

export const formatYearMonth = ({ year, month }) => `${year}-${pad2(month)}`;
