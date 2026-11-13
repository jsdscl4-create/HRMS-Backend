/**
 * Regex source for a free-text search. Special characters are escaped and any
 * run of spaces matches any run of spaces, so "ARIF TURAB (DIGRI)" still finds
 * a name saved as "ARIF TURAB  (DIGRI)".
 */
export const looseSearchPattern = (text) =>
  String(text ?? "")
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
