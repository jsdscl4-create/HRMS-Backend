import { filterReportChartAccounts } from "../../../../utils/userAccess.js";
import { resolveVoucherAmount } from "../../../../utils/voucherAmount.js";
import { TrialBalanceRepository } from "./trialBalance.repository.js";

const repo = new TrialBalanceRepository();

const dayBefore = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

const round3 = (value) => Math.round((Number(value) || 0) * 1000) / 1000;

const normalizeStoreId = (value) => {
  const s = value == null ? "" : String(value).trim();
  if (!s || s === "0" || s === "null" || s === "undefined") return "0";
  return s;
};

const inCodeRange = (code, fromCode, toCode) => {
  const c = String(code || "");
  if (!fromCode && !toCode) return true;
  if (fromCode && toCode) {
    const prefixLen = Math.min(
      fromCode.length,
      toCode.length,
      c.length || fromCode.length,
    );
    const codePrefix = c.substring(0, prefixLen);
    return (
      codePrefix >= fromCode.substring(0, prefixLen) &&
      codePrefix <= toCode.substring(0, prefixLen)
    );
  }
  if (fromCode) {
    const prefixLen = Math.min(fromCode.length, c.length || fromCode.length);
    return c.substring(0, prefixLen) >= fromCode.substring(0, prefixLen);
  }
  const prefixLen = Math.min(toCode.length, c.length || toCode.length);
  return c.substring(0, prefixLen) <= toCode.substring(0, prefixLen);
};

/**
 * Trial Balance — same math as old GET /GernalLager/TrailBalance.
 * Full = year opening + before + period; Opening Only skips period.
 */
export const trialBalanceReportService = async (body, user) => {
  const {
    startDate,
    endDate,
    fromAccountCode = "",
    toAccountCode = "",
    stage = "",
    openingOnly = false,
    storeIds = [],
  } = body;

  // Missing Account Opening year → treat openings as 0 (same as GL / Account Summary).
  // Do not 404 — keeps the Trial Balance window usable.
  const firstOpening = await repo.findOpeningForStart(startDate);
  const openingStart = firstOpening?.DateStart || startDate;
  const before = dayBefore(startDate);
  const fromCode = String(fromAccountCode || "").trim();
  const toCode = String(toAccountCode || "").trim();
  const stageNum = String(stage || "").trim();
  const needBefore = Boolean(
    openingStart && before && String(openingStart) <= String(before),
  );

  const chartPromise = repo.findChartAccounts({ stage: stageNum });

  let periodAgg = [];
  let beforeAgg = [];
  let chartAccounts;

  if (openingOnly) {
    [beforeAgg, chartAccounts] = await Promise.all([
      needBefore
        ? repo.sumByAccount({ from: openingStart, to: before, storeIds })
        : Promise.resolve([]),
      chartPromise,
    ]);
  } else if (needBefore) {
    // One voucher scan for FY-start → report end, split into before + period.
    const [split, charts] = await Promise.all([
      repo.sumSplitByDate({
        from: openingStart,
        splitOn: startDate,
        to: endDate,
        storeIds,
      }),
      chartPromise,
    ]);
    beforeAgg = split.before;
    periodAgg = split.period;
    chartAccounts = charts;
  } else {
    [periodAgg, chartAccounts] = await Promise.all([
      repo.sumByAccount({ from: startDate, to: endDate, storeIds }),
      chartPromise,
    ]);
  }

  chartAccounts = filterReportChartAccounts(chartAccounts, user, {
    keepParents: true,
  });

  const openingMap = new Map();
  const openingRows = Array.isArray(firstOpening?.AccountsData)
    ? firstOpening.AccountsData
    : firstOpening?.AccountsData
      ? Object.values(firstOpening.AccountsData)
      : [];

  for (const item of openingRows) {
    const accountId = String(item?.Account || "").trim();
    if (!accountId) continue;
    const store = normalizeStoreId(item?.store ?? item?.Store ?? "0");
    if (storeIds.length && !storeIds.map(String).includes(store)) continue;

    const prev = openingMap.get(accountId) || { Debit: 0, Credit: 0 };
    prev.Debit += resolveVoucherAmount(item?.Debit);
    prev.Credit += resolveVoucherAmount(item?.Credit);
    openingMap.set(accountId, prev);
  }

  const toAmountMap = (rows) => {
    const map = new Map();
    for (const row of rows || []) {
      const id = String(row?._id ?? "").trim();
      if (!id) continue;
      const prev = map.get(id) || { Debit: 0, Credit: 0 };
      prev.Debit += resolveVoucherAmount(row.Debit);
      prev.Credit += resolveVoucherAmount(row.Credit);
      map.set(id, prev);
    }
    return map;
  };

  const beforeMap = toAmountMap(beforeAgg);
  const periodMap = toAmountMap(periodAgg);

  const accountIds = new Set([
    ...openingMap.keys(),
    ...beforeMap.keys(),
    ...periodMap.keys(),
  ]);

  const coaById = new Map(
    (chartAccounts || []).map((acc) => [String(acc._id), acc]),
  );

  const rows = [];
  for (const accountId of accountIds) {
    const coa = coaById.get(accountId);
    if (!coa) continue;
    if (stageNum && String(coa.Stage) !== stageNum) continue;
    if (!inCodeRange(coa.AccountCode, fromCode, toCode)) continue;

    const openingAmt = openingMap.get(accountId) || { Debit: 0, Credit: 0 };
    const beforeAmt = beforeMap.get(accountId) || { Debit: 0, Credit: 0 };
    const periodAmt = periodMap.get(accountId) || { Debit: 0, Credit: 0 };

    const totalDebit = openingOnly
      ? openingAmt.Debit + beforeAmt.Debit
      : openingAmt.Debit + beforeAmt.Debit + periodAmt.Debit;
    const totalCredit = openingOnly
      ? openingAmt.Credit + beforeAmt.Credit
      : openingAmt.Credit + beforeAmt.Credit + periodAmt.Credit;
    const balance = totalDebit - totalCredit;

    if (totalDebit === 0 && totalCredit === 0) continue;

    const stage3Id = String(
      coa.Stage3 || (String(coa.Stage) === "3" ? accountId : "") || "",
    );
    const stage3Acc = stage3Id ? coaById.get(stage3Id) : null;

    rows.push({
      _id: accountId,
      Account: accountId,
      code: coa.AccountCode || "",
      AccountCode: coa.AccountCode || "",
      AccountName: coa.AccountName || "",
      Stage: coa.Stage,
      Stage3: stage3Id || null,
      Stage3Code: stage3Acc?.AccountCode || coa.masterCode || "",
      Stage3Name:
        stage3Acc?.AccountName ||
        (String(coa.Stage) === "3" ? coa.AccountName : "Unclassified"),
      OpeningDebit: round3(openingAmt.Debit),
      OpeningCredit: round3(openingAmt.Credit),
      BeforeDebit: round3(beforeAmt.Debit),
      BeforeCredit: round3(beforeAmt.Credit),
      PeriodDebit: round3(periodAmt.Debit),
      PeriodCredit: round3(periodAmt.Credit),
      Debit: round3(totalDebit),
      Credit: round3(totalCredit),
      Balance: round3(balance),
    });
  }

  rows.sort((a, b) => {
    const gA = parseFloat(a.Stage3Code) || 0;
    const gB = parseFloat(b.Stage3Code) || 0;
    if (gA !== gB) return gA - gB;
    return (parseFloat(a.code) || 0) - (parseFloat(b.code) || 0);
  });

  const groupMap = new Map();
  for (const row of rows) {
    const key = row.Stage3 || `code:${row.Stage3Code || "NA"}`;
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        Stage3: row.Stage3,
        Stage3Code: row.Stage3Code || "",
        Stage3Name: row.Stage3Name || "Unclassified",
        accounts: [],
        Debit: 0,
        Credit: 0,
        BalanceDebit: 0,
        BalanceCredit: 0,
      });
    }
    const g = groupMap.get(key);
    g.accounts.push(row);
    g.Debit += resolveVoucherAmount(row.Debit);
    g.Credit += resolveVoucherAmount(row.Credit);
    if (row.Balance > 0) g.BalanceDebit += Math.abs(row.Balance);
    if (row.Balance < 0) g.BalanceCredit += Math.abs(row.Balance);
  }

  const groups = Array.from(groupMap.values())
    .map((g) => ({
      ...g,
      Debit: round3(g.Debit),
      Credit: round3(g.Credit),
      BalanceDebit: round3(g.BalanceDebit),
      BalanceCredit: round3(g.BalanceCredit),
      Balance: round3(g.BalanceDebit - g.BalanceCredit),
      accountCount: g.accounts.length,
    }))
    .sort(
      (a, b) => (parseFloat(a.Stage3Code) || 0) - (parseFloat(b.Stage3Code) || 0),
    );

  const totalDebit = rows
    .filter((r) => r.Balance > 0)
    .reduce((sum, r) => sum + Math.abs(r.Balance), 0);
  const totalCredit = rows
    .filter((r) => r.Balance < 0)
    .reduce((sum, r) => sum + Math.abs(r.Balance), 0);

  return {
    status: true,
    startDate,
    endDate,
    openingOnly: Boolean(openingOnly),
    mode: openingOnly ? "opening" : "full",
    openingStart,
    openingEnd: firstOpening?.DateEnd || "",
    beforeDate: before,
    store: storeIds,
    fromAccountCode: fromCode,
    toAccountCode: toCode,
    stage: stageNum || "all",
    rows,
    groups,
    summary: {
      accounts: rows.length,
      stage3Groups: groups.length,
      totalDebit: round3(totalDebit),
      totalCredit: round3(totalCredit),
      difference: round3(totalDebit - totalCredit),
    },
  };
};
