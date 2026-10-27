const money = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Normalize voucher lines: number coerce, exclusive Debit|Credit, drop zeros,
 * then plug any debit/credit gap into Client line (or largest credit/debit).
 */
export const normalizeVoucharData = (rows = []) => {
  const lines = [];

  for (const row of rows || []) {
    if (!row?.Account) continue;
    let Debit = money(row.Debit);
    let Credit = money(row.Credit);

    if (Debit < 0) Debit = 0;
    if (Credit < 0) Credit = 0;

    // mongoose: ek line pe Debit aur Credit dono nahi
    if (Debit > 0 && Credit > 0) {
      if (Debit >= Credit) Credit = 0;
      else Debit = 0;
    }

    if (Debit === 0 && Credit === 0) continue;

    lines.push({
      ...row,
      Debit,
      Credit,
    });
  }

  let TotalDebit = money(lines.reduce((s, l) => s + (Number(l.Debit) || 0), 0));
  let TotalCredit = money(
    lines.reduce((s, l) => s + (Number(l.Credit) || 0), 0),
  );

  const gap = money(TotalDebit - TotalCredit);
  if (gap !== 0 && lines.length) {
    const clientLine = lines.find((l) => l.Client || l.Distrbutor);
    const creditLine = [...lines]
      .filter((l) => (Number(l.Credit) || 0) > 0)
      .sort((a, b) => (Number(b.Credit) || 0) - (Number(a.Credit) || 0))[0];
    const debitLine = [...lines]
      .filter((l) => (Number(l.Debit) || 0) > 0)
      .sort((a, b) => (Number(b.Debit) || 0) - (Number(a.Debit) || 0))[0];

    const target = clientLine || (gap > 0 ? creditLine : debitLine) || creditLine || debitLine;

    if (target) {
      if (gap > 0) {
        // need more credit (or less debit)
        if ((Number(target.Credit) || 0) > 0 || (Number(target.Debit) || 0) === 0) {
          target.Credit = money((Number(target.Credit) || 0) + gap);
          target.Debit = 0;
        } else {
          target.Debit = money((Number(target.Debit) || 0) - gap);
          if (target.Debit < 0) {
            target.Credit = money(Math.abs(target.Debit));
            target.Debit = 0;
          }
        }
      } else {
        const abs = Math.abs(gap);
        if ((Number(target.Debit) || 0) > 0 || (Number(target.Credit) || 0) === 0) {
          target.Debit = money((Number(target.Debit) || 0) + abs);
          target.Credit = 0;
        } else {
          target.Credit = money((Number(target.Credit) || 0) - abs);
          if (target.Credit < 0) {
            target.Debit = money(Math.abs(target.Credit));
            target.Credit = 0;
          }
        }
      }
    }

    TotalDebit = money(lines.reduce((s, l) => s + (Number(l.Debit) || 0), 0));
    TotalCredit = money(
      lines.reduce((s, l) => s + (Number(l.Credit) || 0), 0),
    );
  }

  return {
    VoucharData: lines,
    TotalDebit,
    TotalCredit,
    balanced: Math.abs(TotalDebit - TotalCredit) <= 0.01 && TotalDebit > 0,
  };
};
