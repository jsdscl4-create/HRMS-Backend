import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { rowMatchesReportStores } from "../../../../utils/reportScope.js";
import { resolveAdminAccountId } from "../../../../utils/administrativeAccounts.js";
import {
  reconciliationRepository as repo,
  normalizeStoreId,
} from "./reconciliation.repository.js";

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

const resolveUnclaimedAccountId = async (overrideId = "") => {
  const fromQuery = cleanText(overrideId);
  if (fromQuery) return fromQuery;

  const admin = await repo.findAdministrative();
  const fromAdmin = resolveAdminAccountId(admin, "unclaimedAccount");
  return cleanText(fromAdmin);
};

/**
 * Reconciliation — Unclaimed Account period lines split into Debits / Credits.
 * Parity with old ReconciliationPopup (Type=Voucher own-lines only).
 */
export const reconciliationReportService = async (query) => {
  const { startDate, endDate, accountId: accountOverride } = query;

  await repo.ensureIndexes();

  const accountId = await resolveUnclaimedAccountId(accountOverride);
  if (!accountId) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.reconciliationUnclaimedNotConfigured,
    );
  }

  const account = await repo.findAccountById(accountId);
  if (!account) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.reconciliationAccountNotFound);
  }

  const accountCode = cleanText(account.AccountCode);
  const accountName = cleanText(account.AccountName);
  const lines = (await repo.findPeriodLines({ startDate, endDate, accountId })).filter(
    (line) => rowMatchesReportStores(line.storeRaw, query),
  );

  const storeIds = new Set();
  for (const line of lines) {
    const sid = normalizeStoreId(line.storeRaw);
    if (sid !== "0") storeIds.add(sid);
  }
  const stores = await repo.findStoresByIds([...storeIds]);
  const storeNameById = new Map(
    stores.map((doc) => [String(doc._id), cleanText(doc.StoreName)]),
  );
  storeNameById.set("0", "Head Office");

  const debits = [];
  const credits = [];
  let totalDebit = 0;
  let totalCredit = 0;

  for (const line of lines) {
    const debit = amountOf(line.Debit);
    const credit = amountOf(line.Credit);
    if (!debit && !credit) continue;

    const storeId = normalizeStoreId(line.storeRaw);
    const base = {
      date: voucherDateOf(line.date),
      voucherId: cleanText(line.voucherId),
      voucherNo: cleanText(line.voucherNo),
      voucherType: cleanText(line.voucherType),
      description: cleanText(line.Narration),
      store:
        storeNameById.get(storeId) ||
        (storeId === "0" ? "Head Office" : ""),
      cheque: cleanText(line.Cheque),
      ref: cleanText(line.Ref),
    };
    const lineKey = `${base.voucherId}:${line.lineIndex ?? 0}`;

    // Preserve old behavior: both > 0 → appear in both lists
    if (debit > 0) {
      totalDebit = money(totalDebit + debit);
      debits.push({
        ...base,
        id: `${lineKey}:D`,
        amount: debit,
      });
    }
    if (credit > 0) {
      totalCredit = money(totalCredit + credit);
      credits.push({
        ...base,
        id: `${lineKey}:C`,
        amount: credit,
      });
    }
  }

  return {
    meta: {
      startDate,
      endDate,
      accountId: String(accountId),
      accountCode,
      accountName,
      title: labels.reconciliationReportTitle,
      printedAt: new Date().toISOString(),
    },
    debits,
    credits,
    totals: {
      debitCount: debits.length,
      creditCount: credits.length,
      totalDebit,
      totalCredit,
      difference: money(totalDebit - totalCredit),
    },
  };
};

export const reconciliationMetaService = async () => {
  const accountId = await resolveUnclaimedAccountId("");
  if (!accountId) {
    return {
      configured: false,
      accountId: "",
      accountCode: "",
      accountName: "",
    };
  }
  const account = await repo.findAccountById(accountId);
  return {
    configured: Boolean(account),
    accountId: String(accountId),
    accountCode: cleanText(account?.AccountCode),
    accountName: cleanText(account?.AccountName),
  };
};
