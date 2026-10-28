/** Coerce to finite number, else 0. */
export const asNum = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** Round to 2 decimal places (money / qty). */
export const round2 = (value) => Math.round((asNum(value) || 0) * 100) / 100;

/** Alias used across vouchers / knockoff / invoices. */
export const money = round2;
