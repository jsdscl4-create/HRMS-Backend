/**
 * Invoices with less than this remaining are treated as settled (round-off
 * leftovers like 0.20 / 0.88) and hidden from Invoice Aging — same as the old app.
 */
export const invoiceAgingMinRemaining = 1;
