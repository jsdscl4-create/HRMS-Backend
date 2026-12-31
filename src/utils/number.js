import { resolveVoucherAmount } from "./voucherAmount.js";

/** Coerce to finite number, else 0. Trims spaces and strips commas. */
export const asNum = (value) => resolveVoucherAmount(value);

/** Round to 2 decimal places (money / qty). */
export const round2 = (value) => Math.round((asNum(value) || 0) * 100) / 100;

/** Alias used across vouchers / knockoff / invoices. */
export const money = round2;
