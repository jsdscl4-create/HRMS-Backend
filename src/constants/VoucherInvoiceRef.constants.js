/** CR / BR / JV only — other voucher types never appear. */
export const voucherInvoiceRefTypes = ["CR", "BR", "JV"];

/**
 * After trim, these "refs" do not count as a filled invoice reference.
 * Empty string is listed for clarity; the non-empty check already drops it.
 */
export const voucherInvoiceRefEmptyValues = [
  "",
  "Advance",
  "UnRealized",
  "undefined",
  "null",
];

export const voucherInvoiceRefDefaultLimit = 500;
export const voucherInvoiceRefMaxLimit = 1000;
export const voucherInvoiceRefExportBatch = 2000;

/** Columns the client may ask the server to sort by. */
export const voucherInvoiceRefSortFields = [
  "date",
  "voucherNumber",
  "voucherType",
  "status",
  "clientCode",
  "clientName",
  "clientRef2",
  "ref",
  "chq",
  "credit",
  "narration",
  "store",
];

export const voucherInvoiceRefDefaultSort = {
  sortBy: "date",
  sortDir: "asc",
};
