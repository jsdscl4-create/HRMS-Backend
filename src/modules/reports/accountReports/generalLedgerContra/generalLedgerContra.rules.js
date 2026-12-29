import { resolveVoucherAmount } from "../../../../utils/voucherAmount.js";

const CONTRA_LIST_LIMIT = 20;

const accountIdOf = (value) => String(value?._id ?? value ?? "").trim();

const lineSide = (line) =>
  resolveVoucherAmount(line?.Debit) > 0 ? "Dr" : "Cr";

/**
 * Opposite-side accounts for one ledger line.
 * The line itself is excluded. Zero-amount lines are ignored.
 * Same account on the opposite side stays visible.
 */
export const contraForLine = (allLines = [], lineIndex = 0) => {
  const lines = Array.isArray(allLines) ? allLines : [];
  const current = lines[lineIndex] || {};
  const debit = resolveVoucherAmount(current.Debit);
  const credit = resolveVoucherAmount(current.Credit);
  if (!debit && !credit) {
    return { contraCount: 0, contraLines: [] };
  }

  const side = debit > 0 ? "Dr" : lineSide(current);
  const byAccount = new Map();

  lines.forEach((line, index) => {
    if (index === lineIndex) return;
    const lineDebit = resolveVoucherAmount(line?.Debit);
    const lineCredit = resolveVoucherAmount(line?.Credit);
    if (!lineDebit && !lineCredit) return;
    const opposite =
      (side === "Dr" && lineCredit > 0) || (side === "Cr" && lineDebit > 0);
    if (!opposite) return;

    const account = accountIdOf(line?.Account);
    if (!account) return;
    const amount = lineDebit || lineCredit;
    const prev = byAccount.get(account);
    if (prev) {
      prev.Amount = Math.round((prev.Amount + amount) * 1000) / 1000;
      return;
    }
    byAccount.set(account, { Account: account, Amount: amount });
  });

  return {
    contraCount: byAccount.size,
    contraLines: [...byAccount.values()],
  };
};

export const attachContraFields = (row, chartById) => {
  const { contraCount, contraLines } = contraForLine(
    row?.allLines,
    Number(row?.lineIndex) || 0,
  );

  if (contraCount === 0) {
    return {
      ...row,
      ContraAccount: null,
      ContraAccountCode: "",
      ContraAccountName: "",
      ContraCount: 0,
    };
  }

  if (contraCount === 1) {
    const only = contraLines[0];
    const chart = chartById.get(only.Account);
    return {
      ...row,
      ContraAccount: only.Account,
      ContraAccountCode: chart?.AccountCode || "",
      ContraAccountName: chart?.AccountName || only.Account,
      ContraCount: 1,
      ContraUnknown: !chart,
    };
  }

  const limited = contraLines.slice(0, CONTRA_LIST_LIMIT).map((item) => {
    const chart = chartById.get(item.Account);
    return {
      Account: item.Account,
      Code: chart?.AccountCode || "",
      Name: chart?.AccountName || item.Account,
      Amount: item.Amount,
      unknown: !chart,
    };
  });

  return {
    ...row,
    ContraAccount: "Various",
    ContraAccountCode: "",
    ContraAccountName: "Various",
    ContraCount: contraCount,
    ContraList: limited,
    ContraMore: Math.max(0, contraCount - limited.length),
  };
};

export const rowMatchesContraFilter = (row, contraAccountId) => {
  const wanted = String(contraAccountId || "").trim();
  if (!wanted) return true;
  if (row?.Type !== "Voucher") return true;
  if (String(row.ContraAccount || "") === wanted) return true;
  return (row.ContraList || []).some(
    (item) => String(item.Account || "") === wanted,
  );
};
