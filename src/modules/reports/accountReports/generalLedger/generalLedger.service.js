import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { reportAssignedAccountIds } from "../../../../utils/userAccess.js";
import {
  GeneralLedgerRepository,
  normalizeStoreId,
} from "./generalLedger.repository.js";

const repo = new GeneralLedgerRepository();

const dayBefore = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

const cleanText = (value) => {
  const text = String(value ?? "").trim();
  if (!text || text === "undefined" || text === "null") return "";
  return text;
};

const refNoOf = (item) =>
  cleanText(item?.InvoiceRef) ||
  cleanText(item?.SalesFlowRef) ||
  cleanText(item?.Ref) ||
  // Cash/Bank receipt Advance lines store marker in ClientRef2.
  cleanText(item?.ClientRef2) ||
  cleanText(item?.Cheque) ||
  cleanText(item?.ChqNumber) ||
  cleanText(item?.Chq);

const refDateOf = (item) =>
  cleanText(item?.RefDate) || cleanText(item?.Slip) || "";

/** Packed row layout — cuts JSON key repetition on large year ranges. */
const GL_ROW_COLUMNS = [
  "date",
  "voucherNo",
  "voucherType",
  "voucherId",
  "storeName",
  "refNo",
  "refDate",
  "description",
  "debit",
  "credit",
  "balance",
  "isOpening",
];

const packSectionRows = (rows) => {
  if (!Array.isArray(rows) || rows.length < 80) {
    return { rows };
  }
  return {
    rowColumns: GL_ROW_COLUMNS,
    rowValues: rows.map((row) =>
      GL_ROW_COLUMNS.map((key) => {
        if (key === "isOpening") return row.isOpening ? 1 : 0;
        const value = row[key];
        if (value == null || value === "") return null;
        return value;
      }),
    ),
  };
};

/**
 * Build ready General Ledger sections (opening + period lines + running balance).
 * One backend call for all Stage-4 accounts in From/To range.
 *
 * Report permission gates the API. isBoss sees every account. Other users
 * see only assigned ChartOfAccounts; empty assignment returns no accounts.
 */
export const generalLedgerReportService = async (body, user) => {
  const {
    startDate,
    endDate,
    fromAccountCode = "",
    toAccountCode = "",
    accountIds = [],
    storeIds = [],
    stage = "0",
  } = body;

  const accounts = await repo.findStage4Accounts({
    fromAccountCode,
    toAccountCode,
    accountIds,
    allowedAccountIds: reportAssignedAccountIds(user),
    stage,
  });

  if (!accounts.length) {
    return {
      meta: {
        startDate,
        endDate,
        fromAccountCode,
        toAccountCode,
        storeIds,
        openingAsOn: dayBefore(startDate),
      },
      sections: [],
      totals: { totalDebit: 0, totalCredit: 0, accountCount: 0 },
    };
  }

  const resolvedAccountIds = accounts.map((acc) => String(acc._id));
  const accountSet = new Set(resolvedAccountIds);
  // Only the departments the user picked. "0" is Head Office and is included
  // only when that option is selected — not alongside every other store.
  const storeSet = storeIds.length
    ? new Set(storeIds.map(String))
    : null;

  const firstOpening = await repo.findOpeningForStart(startDate);
  const fyStart = firstOpening?.DateStart || startDate;
  const before = dayBefore(startDate);

  const [periodRowsRaw, beforeSums] = await Promise.all([
    repo.findPeriodLines({
      startDate,
      endDate,
      accountIds: resolvedAccountIds,
      storeIds,
    }),
    repo.findBeforeSums({
      from: fyStart,
      to: before,
      accountIds: resolvedAccountIds,
      storeIds,
    }),
  ]);

  const periodWithRefs = await repo.withPrAndSlInvoiceRefs(periodRowsRaw || []);

  const yearOpening = (firstOpening?.AccountsData || [])
    .map((item) => ({
      Account: String(item.Account || ""),
      Debit: money(item.Debit),
      Credit: money(item.Credit),
      store: normalizeStoreId(
        item.store != null &&
          String(item.store).trim() !== "" &&
          String(item.store) !== "0"
          ? item.store
          : (item.Store ?? "0"),
      ),
      Type: "VoucherBefore",
    }))
    .filter((item) => {
      if (!item.Account || !accountSet.has(item.Account)) return false;
      if (storeSet && !storeSet.has(item.store)) return false;
      return item.Debit || item.Credit;
    });

  const beforeRows = (beforeSums || [])
    .map((row) => ({
      Account: String(row?._id?.Account || ""),
      store: normalizeStoreId(row?._id?.store),
      Debit: money(row.Debit),
      Credit: money(row.Credit),
      Type: "VoucherBefore",
      VoucherDate: before,
      VoucherNumber: "BEFORE",
      Narration: "Movement before period",
    }))
    .filter((row) => row.Account && (row.Debit || row.Credit));

  const storeNameIds = new Set();
  for (const row of periodWithRefs) {
    const sid = normalizeStoreId(row.store);
    if (sid && sid !== "0") storeNameIds.add(sid);
  }
  for (const id of storeIds) {
    if (id && id !== "0") storeNameIds.add(String(id));
  }

  const stores = await repo.findStoresByIds([...storeNameIds]);
  const storeNameById = new Map(
    stores.map((doc) => [String(doc._id), cleanText(doc.StoreName)]),
  );
  storeNameById.set("0", "Head Office");

  const rowsByAccount = new Map();
  const pushRow = (accountId, row) => {
    if (!rowsByAccount.has(accountId)) rowsByAccount.set(accountId, []);
    rowsByAccount.get(accountId).push(row);
  };

  for (const row of yearOpening) pushRow(row.Account, row);
  for (const row of beforeRows) pushRow(row.Account, row);
  for (const row of periodWithRefs) {
    const accountId = String(row.Account || "");
    if (!accountId || !accountSet.has(accountId)) continue;
    pushRow(accountId, row);
  }

  const sections = [];
  let totalDebit = 0;
  let totalCredit = 0;

  for (const acc of accounts) {
    const accountId = String(acc._id);
    const accountRows = rowsByAccount.get(accountId) || [];

    const openingEntries = accountRows.filter(
      (item) => item.Type === "VoucherBefore",
    );
    const mainEntries = accountRows
      .filter((item) => item.Type === "Voucher")
      .sort((a, b) => {
        const dateCmp = String(a.VoucherDate || "").localeCompare(
          String(b.VoucherDate || ""),
        );
        if (dateCmp !== 0) return dateCmp;
        return String(a.VoucherNumber || "").localeCompare(
          String(b.VoucherNumber || ""),
        );
      });

    let openingDebit = 0;
    let openingCredit = 0;
    for (const item of openingEntries) {
      openingDebit += money(item.Debit);
      openingCredit += money(item.Credit);
    }
    openingDebit = money(openingDebit);
    openingCredit = money(openingCredit);
    const openingBalance = money(openingDebit - openingCredit);

    // Skip quiet accounts unless user pinned an exact From/To account code
    const codePinned =
      String(fromAccountCode || "").trim() &&
      String(fromAccountCode).trim() === String(toAccountCode || "").trim();
    if (
      !mainEntries.length &&
      !openingDebit &&
      !openingCredit &&
      !codePinned
    ) {
      continue;
    }

    let runningBalance = openingBalance;
    const rows = [
      {
        date: before,
        voucherNo: "",
        voucherType: "",
        voucherId: "",
        storeName: "",
        refNo: "",
        refDate: "",
        description: `OPENING BAL. AS ON : ${before}`,
        debit: openingBalance > 0 ? openingBalance : 0,
        credit: openingBalance < 0 ? money(Math.abs(openingBalance)) : 0,
        balance: openingBalance,
        isOpening: true,
      },
    ];

    let debitTotal = 0;
    let creditTotal = 0;

    for (const item of mainEntries) {
      const debit = money(item.Debit);
      const credit = money(item.Credit);
      debitTotal = money(debitTotal + debit);
      creditTotal = money(creditTotal + credit);
      runningBalance = money(runningBalance + debit - credit);

      const storeId = normalizeStoreId(item.store);
      rows.push({
        date: cleanText(item.VoucherDate),
        voucherNo: cleanText(item.VoucherNumber),
        voucherType: cleanText(item.VoucherType),
        voucherId: String(item._id || item.id || ""),
        storeName: storeNameById.get(storeId) || (storeId === "0" ? "Head Office" : ""),
        refNo: refNoOf(item),
        refDate: refDateOf(item),
        description:
          cleanText(item.Narration) || cleanText(item.FirstNarration),
        debit,
        credit,
        balance: runningBalance,
        isOpening: false,
      });
    }

    totalDebit = money(totalDebit + debitTotal);
    totalCredit = money(totalCredit + creditTotal);

    sections.push({
      accountId,
      accountCode: cleanText(acc.AccountCode),
      accountName: cleanText(acc.AccountName),
      openingBalance,
      closingBalance: runningBalance,
      debitTotal,
      creditTotal,
      ...packSectionRows(rows),
    });
  }

  return {
    meta: {
      startDate,
      endDate,
      fromAccountCode,
      toAccountCode,
      storeIds,
      openingAsOn: before,
      printedBy: cleanText(
        [user?.firstname, user?.lastname].filter(Boolean).join(" "),
      ),
      reportTitle: labels.generalLedgerReport,
    },
    sections,
    totals: {
      totalDebit,
      totalCredit,
      accountCount: sections.length,
    },
  };
};
