/** Invoice aging always starts here, whatever the report period is. */
export const clientAgingLedgerAgingStart = "2020-07-01";

/** An invoice only counts toward Aging when its open amount is above this. */
export const clientAgingLedgerMinInvoiceAging = 1;

/** A client row is dropped when every figure is within this of zero. */
export const clientAgingLedgerMinAmount = 0.5;

/** Voucher lines that carry an unused (knockoff) credit are tagged "Advance". */
export const clientAgingLedgerAdvanceRef = /advance/i;

/** Store values that mean "no department" on a voucher / opening line. */
export const clientAgingLedgerNoStoreValues = ["", "0"];

/** Distributor invoices counted as posted (legacy rows store "true"). */
export const clientAgingLedgerPostedStatuses = ["Posted", "true", true];
