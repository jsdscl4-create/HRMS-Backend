/** Invoice aging always starts here, whatever the report period is. */
export const clientAgingLedgerAgingStart = "2020-07-01";

/** An invoice only counts toward Aging when its open amount is above this. */
export const clientAgingLedgerMinInvoiceAging = 1;

/** A client only gets a row when one of its aging / ledger / credit figures is above this. */
export const clientAgingLedgerMinAmount = 0.5;

/** Store values that mean "no department" on a voucher / opening line. */
export const clientAgingLedgerNoStoreValues = ["", "0"];

/** Distributor invoices counted as posted (legacy rows store "true"). */
export const clientAgingLedgerPostedStatuses = ["Posted", "true", true];
