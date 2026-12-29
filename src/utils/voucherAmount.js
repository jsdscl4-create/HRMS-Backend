/**
 * Resolve a voucher Debit/Credit value to a number.
 * Legacy rows store amounts as strings, sometimes with commas or trailing spaces
 * such as "2444.15 ". Mongo `$convert` treats those as errors and reports use 0.
 */
export const resolveVoucherAmount = (value) => {
  if (value == null || value === "") return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "boolean") return value ? 1 : 0;
  const text = String(value).replace(/,/g, "").trim();
  if (!text) return 0;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : 0;
};

/** Mongo aggregation form of `resolveVoucherAmount`. */
export const voucherAmountExpr = (fieldPath) => ({
  $convert: {
    input: {
      $replaceAll: {
        input: {
          $trim: {
            input: { $toString: { $ifNull: [fieldPath, "0"] } },
          },
        },
        find: ",",
        replacement: "",
      },
    },
    to: "double",
    onError: 0,
    onNull: 0,
  },
});
