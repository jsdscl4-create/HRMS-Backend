import { asNum } from "../../../../utils/number.js";

const text = (value) => String(value ?? "").trim();

/**
 * Walk PaymentDetail from the END (latest first). Nested arrays walk from end too.
 * First Chq and first Cash win — never sum.
 * Credit = TotalAmount - cheque - cash (shortage cancels in credit).
 * UI Cash = cash - shortage.
 */
export const getPaymentDetail = (row = {}) => {
  const details = Array.isArray(row.PaymentDetail) ? row.PaymentDetail : [];
  let chequeNumber = "";
  let chequeAmount = 0;
  let cashAmount = 0;

  for (let i = details.length - 1; i >= 0; i -= 1) {
    const entry = details[i];
    if (Array.isArray(entry)) {
      for (let j = entry.length - 1; j >= 0; j -= 1) {
        const item = entry[j];
        if (!item || typeof item !== "object") continue;
        const type = text(item.Type ?? item.type);
        if (!chequeNumber && type === "Chq") {
          chequeNumber = text(item.ChqNumber);
          chequeAmount = asNum(item.Amount);
        }
        if (cashAmount === 0 && type === "Cash") {
          cashAmount = asNum(item.Amount);
        }
      }
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const type = text(entry.Type ?? entry.type);
    if (!chequeNumber && type === "Chq") {
      chequeNumber = text(entry.ChqNumber);
      chequeAmount = asNum(entry.Amount);
    }
    if (cashAmount === 0 && type === "Cash") {
      cashAmount = asNum(entry.Amount);
    }
  }

  const shortage = asNum(row.Shortage);
  const totalAmount = asNum(row.TotalAmount);
  const cashAfterShortage = cashAmount - shortage;
  const creditAmount = totalAmount - chequeAmount - cashAmount;

  return {
    chequeNumber,
    chequeAmount,
    cashAmount,
    shortage,
    cashAfterShortage,
    creditAmount,
    totalAmount,
  };
};
