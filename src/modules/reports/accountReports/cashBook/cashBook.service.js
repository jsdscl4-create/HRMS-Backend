import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import {
  isReportAccountAllowed,
  reportAssignedAccountIds,
} from "../../../../utils/userAccess.js";
import {
  cashBookRepository as repo,
  normalizeStoreId,
} from "./cashBook.repository.js";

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

const voucherDateOf = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(value ?? "").trim().slice(0, 10);
};

const amountOf = (value) => money(value);

const paymentStatusOf = (status) => {
  const s = String(status ?? "").trim().toLowerCase();
  if (s === "true" || s === "accepted" || s === "voucher") return "Voucher";
  if (s === "reject" || s === "rejected") return "Reject";
  return "Pending";
};

/**
 * Cash Book — contra-line view with Dr/Cr swap (parity with old CashBookPopup).
 * Live Cash Book includes every voucher in the date range, posted or not.
 * Opening = FY opening + own-line movements through dayBefore.
 */
export const cashBookReportService = async (body, user) => {
  const { startDate, endDate, accountId, storeIds = [] } = body;

  await repo.ensureIndexes();

  const account = await repo.findAccountById(accountId);
  if (!account || !isReportAccountAllowed(account._id, user)) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cashBookAccountNotFound);
  }

  const accountCode = cleanText(account.AccountCode);
  const accountName = cleanText(account.AccountName);
  const before = dayBefore(startDate);
  const cashId = String(accountId);

  const openingDoc = await repo.findOpeningForStart(startDate);
  const fyStart = openingDoc?.DateStart || startDate;

  let yearOpeningDebit = 0;
  let yearOpeningCredit = 0;
  for (const item of openingDoc?.AccountsData || []) {
    if (String(item.Account || "") !== cashId) continue;
    yearOpeningDebit += amountOf(item.Debit);
    yearOpeningCredit += amountOf(item.Credit);
  }

  const beforeSums = await repo.findBeforeSums({
    from: fyStart,
    to: before,
    accountId,
  });

  const openingBalance = money(
    yearOpeningDebit +
      amountOf(beforeSums.Debit) -
      (yearOpeningCredit + amountOf(beforeSums.Credit)),
  );

  const vouchers = await repo.findCashBookVouchers({
    startDate,
    endDate,
    accountId,
  });

  const contraAccountIds = new Set();
  const storeIdSet = new Set();
  for (const voucher of vouchers) {
    for (const entry of voucher.VoucharData || []) {
      const entryAccount = String(entry?.Account ?? "");
      if (!entryAccount || entryAccount === cashId) continue;
      contraAccountIds.add(entryAccount);
      const sid = normalizeStoreId(entry?.store ?? entry?.Store);
      if (sid !== "0") storeIdSet.add(sid);
    }
  }

  const [contraAccounts, stores] = await Promise.all([
    repo.findAccountsByIds([...contraAccountIds]),
    repo.findStoresByIds([...storeIdSet]),
  ]);

  const accountLabelById = new Map(
    contraAccounts.map((acc) => {
      const code = cleanText(acc.AccountCode);
      const name = cleanText(acc.AccountName);
      return [
        String(acc._id),
        code ? `${code} - ${name}` : name || String(acc._id),
      ];
    }),
  );
  const storeNameById = new Map(
    stores.map((doc) => [String(doc._id), cleanText(doc.StoreName)]),
  );
  storeNameById.set("0", "Head Office");

  let runningBalance = openingBalance;
  let totalDebit = 0;
  let totalCredit = 0;
  const movementRows = [];

  for (const voucher of vouchers) {
    const voucherDate = voucherDateOf(voucher.VoucherDate);
    const voucherNo = cleanText(voucher.VoucherNumber);
    const voucherType = cleanText(voucher.VoucherType);
    const voucherId = String(voucher._id || "");

    for (const entry of voucher.VoucharData || []) {
      const entryAccount = String(entry?.Account ?? "");
      if (!entryAccount || entryAccount === cashId) continue;

      // Cash perspective: other Credit → Debit, other Debit → Credit
      const debit = amountOf(entry?.Credit);
      const credit = amountOf(entry?.Debit);
      if (!debit && !credit) continue;

      const storeId = normalizeStoreId(entry?.store ?? entry?.Store);
      if (storeIds.length && !storeIds.map(String).includes(storeId)) {
        continue;
      }

      totalDebit = money(totalDebit + debit);
      totalCredit = money(totalCredit + credit);
      runningBalance = money(runningBalance + debit - credit);

      const refNo =
        cleanText(entry?.ChequeNo) ||
        cleanText(entry?.RefNo) ||
        cleanText(entry?.Ref) ||
        cleanText(entry?.ClientRef2) ||
        cleanText(voucher.ChequeNumber) ||
        cleanText(voucher.Cheque);
      const refDate =
        cleanText(entry?.ChequeDate) ||
        cleanText(entry?.RefDate) ||
        cleanText(entry?.Slip);

      movementRows.push({
        kind: "movement",
        date: voucherDate,
        voucherId,
        voucherNo,
        voucherType,
        store: storeNameById.get(storeId) || (storeId === "0" ? "Head Office" : ""),
        account: accountLabelById.get(entryAccount) || entryAccount,
        description: cleanText(entry?.Narration),
        debit,
        credit,
        balance: runningBalance,
        refNo,
        refDate,
      });
    }
  }

  movementRows.sort((a, b) => {
    const dateCmp = String(a.date).localeCompare(String(b.date));
    if (dateCmp !== 0) return dateCmp;
    return String(a.voucherNo).localeCompare(String(b.voucherNo));
  });

  // Recompute running balance after sort (order-stable)
  runningBalance = openingBalance;
  for (const row of movementRows) {
    runningBalance = money(runningBalance + row.debit - row.credit);
    row.balance = runningBalance;
  }

  const openingRow = {
    kind: "opening",
    date: before,
    voucherId: null,
    voucherNo: "",
    voucherType: "",
    store: "",
    account: "",
    description: `OPENING BALANCE AS ON ${before}`,
    debit: 0,
    credit: 0,
    balance: openingBalance,
    refNo: "",
    refDate: "",
  };

  const closing = money(openingBalance + totalDebit - totalCredit);

  // Payment received summary
  const paymentLines = await repo.findPaymentLines({
    startDate,
    endDate,
    accountId,
    storeIds,
  });
  const paymentLookups = await repo.loadPaymentLookups(paymentLines);

  const paymentRows = [];
  let paymentTotal = 0;
  let voucherTotal = 0;
  let pendingTotal = 0;
  let rejectTotal = 0;

  for (const line of paymentLines) {
    const debit = amountOf(line.Debit);
    const credit = amountOf(line.Credit);
    const amount = credit > 0 ? credit : debit;
    const status = paymentStatusOf(line.status);
    const storeId = normalizeStoreId(line.Store);
    const mainId = String(line.ReciptMainAccount || "");

    paymentRows.push({
      date: cleanText(line.ReciptDate),
      voucherNo: cleanText(line.ReciptNumber),
      client: paymentLookups.clientNameById.get(String(line.Client || "")) || "",
      description: cleanText(line.Narration),
      amount,
      status,
      account: paymentLookups.accountById.get(mainId) || "",
      store:
        paymentLookups.storeById.get(storeId) ||
        (storeId === "0" ? "Head Office" : ""),
    });

    paymentTotal = money(paymentTotal + amount);
    if (status === "Voucher") voucherTotal = money(voucherTotal + amount);
    else if (status === "Reject") rejectTotal = money(rejectTotal + amount);
    else pendingTotal = money(pendingTotal + amount);
  }

  return {
    meta: {
      startDate,
      endDate,
      dayBefore: before,
      accountId: cashId,
      accountCode,
      accountName,
      printedAt: new Date().toISOString(),
    },
    openingBalance,
    rows: [openingRow, ...movementRows],
    totals: {
      debit: totalDebit,
      credit: totalCredit,
      closing,
    },
    paymentReceived: {
      rows: paymentRows,
      total: paymentTotal,
      voucherTotal,
      pendingTotal,
      rejectTotal,
    },
  };
};

export const cashBookAccountsService = async (query = {}, user) => {
  const admin = await repo.findAdministrative();
  const series = cleanText(admin?.cashAccountSeries) || "10201";
  const data = await repo.findCashAccounts({
    search: query.search || "",
    limit: query.limit || 50,
    series,
    accountIds: reportAssignedAccountIds(user),
  });
  return {
    series,
    data: data.map((acc) => ({
      _id: String(acc._id),
      AccountCode: cleanText(acc.AccountCode),
      AccountName: cleanText(acc.AccountName),
    })),
  };
};
