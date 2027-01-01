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

const narrationText = (value) => String(value ?? "").trim();

/**
 * BP/CP/CR/BR: if the cash/bank main line has no narration (empty remarks
 * or received-from), copy the first table line's narration onto that main line.
 */
export const fillEmptyMainAccountNarration = (rows, mainAccountId) => {
  const list = Array.isArray(rows) ? rows : [];
  const mainId = accountIdOf(mainAccountId);
  if (!mainId || !list.length) return list;

  const firstParty = list.find(
    (row) => accountIdOf(row?.Account) !== mainId,
  );
  const firstNarration = narrationText(firstParty?.Narration);
  if (!firstNarration) return list;

  return list.map((row) => {
    if (accountIdOf(row?.Account) !== mainId) return row;
    if (narrationText(row?.Narration)) return row;
    return { ...row, Narration: firstNarration };
  });
};

/** BPV/CPV: Dr party lines, Cr deductions, then bank/cash credit. */
export const orderPaymentVoucherLines = (rows, mainAccountId) => {
  const { party, main } = splitMain(rows, mainAccountId);
  const { debit, credit, rest } = splitSides(party);
  return fillEmptyMainAccountNarration(
    withIds([...debit, ...credit, ...rest, ...main]),
    mainAccountId,
  );
};

/** BRV/CRV: Cr party lines, Dr deductions, then bank/cash debit. */
export const orderReceiptVoucherLines = (rows, mainAccountId) => {
  const { party, main } = splitMain(rows, mainAccountId);
  const { debit, credit, rest } = splitSides(party);
  return fillEmptyMainAccountNarration(
    withIds([...credit, ...debit, ...rest, ...main]),
    mainAccountId,
  );
};

/** JV: Dr top, Cr bottom. */
export const orderJournalVoucherLines = (rows) => {
  const { debit, credit, rest } = splitSides(rows);
  return withIds([...debit, ...credit, ...rest]);
};
