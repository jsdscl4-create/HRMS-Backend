const amountOf = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const accountIdOf = (value) => String(value?._id ?? value ?? "").trim();

const splitSides = (rows = []) => {
  const debit = [];
  const credit = [];
  const rest = [];
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const debitAmt = amountOf(row?.Debit);
    const creditAmt = amountOf(row?.Credit);
    if (debitAmt > 0) debit.push(row);
    else if (creditAmt > 0) credit.push(row);
    else rest.push(row);
  });
  return { debit, credit, rest };
};

const splitMain = (rows, mainAccountId) => {
  const mainId = accountIdOf(mainAccountId);
  const party = [];
  const main = [];
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    if (mainId && accountIdOf(row?.Account) === mainId) main.push(row);
    else party.push(row);
  });
  return { party, main };
};

const withIds = (rows) =>
  rows.map((row, index) => ({
    ...row,
    id: index + 1,
  }));

/** BPV/CPV: Dr party lines, Cr deductions, then bank/cash credit. */
export const orderPaymentVoucherLines = (rows, mainAccountId) => {
  const { party, main } = splitMain(rows, mainAccountId);
  const { debit, credit, rest } = splitSides(party);
  return withIds([...debit, ...credit, ...rest, ...main]);
};

/** BRV/CRV: Cr party lines, Dr deductions, then bank/cash debit. */
export const orderReceiptVoucherLines = (rows, mainAccountId) => {
  const { party, main } = splitMain(rows, mainAccountId);
  const { debit, credit, rest } = splitSides(party);
  return withIds([...credit, ...debit, ...rest, ...main]);
};

/** JV: Dr top, Cr bottom. */
export const orderJournalVoucherLines = (rows) => {
  const { debit, credit, rest } = splitSides(rows);
  return withIds([...debit, ...credit, ...rest]);
};
