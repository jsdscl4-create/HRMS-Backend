/** Strip to digits only (e.g. "01000003" → "01000003", "PR02" → "02"). */
export const codeDigits = (value) => String(value ?? "").replace(/\D/g, "");

export const codeSeq = (value) => Number(codeDigits(value)) || 0;

/**
 * Format sequence, keeping at least `minWidth` digits (default 2).
 * Preserves legacy long pads: last "000003" → next "000004".
 */
export const formatCode = (seq, minWidth = 2) => {
  const n = Number(seq);
  const safe = Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
  const text = String(safe);
  const width = Math.max(2, Number(minWidth) || 2, text.length);
  return text.padStart(width, "0");
};

/**
 * Next code after `lastCode`.
 * Width follows the last code's digit length (min 2) so 000003 → 000004, not 4.
 */
export const getNextCode = (lastCode) => {
  const digits = codeDigits(lastCode);
  const lastSeq = Number(digits) || 0;
  const width = Math.max(2, digits.length || 2);
  return formatCode(lastSeq + 1, width);
};

/** Bulk: sequential codes starting after lastCode. */
export const addCodes = (entries, lastCode, field = "code") => {
  let last = lastCode;
  return entries.map((entry) => {
    last = getNextCode(last);
    return { ...entry, [field]: last };
  });
};
