/**
 * How many invoice refs go into one `$in` voucher / cheque lookup. Voucher refs
 * have no index (the `$or` forces a collection scan), so keep this large —
 * fewer, bigger lookups mean fewer scans.
 */
export const invoicePaymentAgingChunkSize = 20000;

/** Unposted receipts (voucher not created yet) still count as payment. */
export const invoicePaymentAgingPendingReceiptStatuses = [
  "False",
  "false",
  false,
  "Pending",
  "pending",
];

/** Receipt rows that are not tied to an invoice. */
export const invoicePaymentAgingSkippedRefs = ["Advance", "UnRealized"];

/**
 * Cheques not yet realised. Normalised (lower-case, no spaces) before compare;
 * an empty status counts as pending. Bounced / rejected / returned / cleared
 * cheques are excluded.
 */
export const invoicePaymentAgingUnusedChequeStatuses = [
  "",
  "pending",
  "received",
  "deposit",
];

/** Legacy collection has the "reciveds" typo; the new one is spelled correctly. */
export const invoicePaymentAgingChequeCollections = [
  "customerchqreciveds",
  "customerchqreceiveds",
];
