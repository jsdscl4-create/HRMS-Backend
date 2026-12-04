/** Placeholder / junk values that must never be stored as Bank Name. */
const INVALID_BANK_NAMES = new Set([
  "n/a",
  "na",
  "n.a",
  "n.a.",
  "#n/a",
  "null",
  "(null)",
  "#null",
  "empty",
  "undefined",
  "y=undefined",
  "yundefined",
  "nil",
  "none",
  "-",
  "--",
]);

const normalizeBankKey = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");

/** Trimmed bank name, or "" when empty / placeholder junk. */
export const formatBankName = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const key = normalizeBankKey(text);
  if (INVALID_BANK_NAMES.has(key)) return "";
  if (INVALID_BANK_NAMES.has(text.trim().toLowerCase())) return "";
  return text;
};

/** True when value is a real bank name (not empty / N/A / Null / Undefined…). */
export const isValidBankName = (value) => Boolean(formatBankName(value));
