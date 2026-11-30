import { idHex as idOf } from "./objectId.js";

/**
 * Legacy ErpBackend Administrative field → HRMS field.
 * Old docs store Client/Vendor/...; new schema uses customers/vendors/...
 */
const LEGACY_ADMIN_ACCOUNT_ALIASES = {
  customers: ["Client"],
  vendors: ["Vendor"],
  gst: ["Gst"],
  advanceTax: ["AdvanceTax"],
  purchaseDiscount: ["PurchaseDiscount"],
  retailTradeOffers: ["RetailTradeOffer"],
  wholeSaleTradeOffers: ["WholeSaleTradeOffer"],
  retailPowerDrive: ["RetailPowerDrive"],
  hotZoneDrive: ["HotZoneDrive"],
  wholeSaleDeal: ["WholeSaleDeal"],
  distributorDiscount: ["DitributerDiscount", "AdvanceDisCount"],
  withholdingTax: ["WithholdingTax"],
  costOfGoodsSold: ["COSTOFSALES"],
  damageExpireClaim: ["DAMAGEEXPIRECLAIM"],
  tts: ["TTS"],
  differenceAccount: ["DifferenceExpense"],
  subDistributionPromotion: ["SubDistributionPromotion"],
  retailWholeSale: ["RetailWholeSale"],
  specialDiscount: ["SpecialDiscount"],
  tradeOffer: ["TradeOffer"],
  unrealizedAccount: ["UnRealizeAc"],
  unclaimedAccount: ["UnclaimedAc"],
  transporter: ["TransporterPayable", "TransportExp"],
  specialTradeOffer: ["SpecialTO"],
  shortageAndAccessStock: ["ShortageandAccessStock"],
  advanceAccount: ["advance"],
  loanAccount: ["loan"],
  ebfAccount: ["ebf", "EBF", "EBFAccount"],
  ebfProfitExp: ["EbfProfitExp", "ebfProfitExp", "EBFProfitExp"],
  badDebtAccount: ["BaddeptsForStaff", "badDebt", "BadDebt", "badDebtAccount"],
  shortageAccount: ["shortageAccount"],
  salesRevenue: ["salesRevenue"],
  finishedGoods: ["finishedGoods"],
  pettyCashAccount: ["pettyCashAccount"],
};

/** Same name hints as FE Administrative.constants — used when saved admin field is empty. */
const ADMIN_ACCOUNT_MATCH_NAMES = {
  customers: ["sundary debtor", "sundry debtor", "customers"],
  vendors: [
    "sundary creditors",
    "sundry creditors",
    "sundry creditor",
    "trade creditors",
    "accounts payable",
    "trade payables",
    "vendors",
    "creditors",
    "payable",
  ],
  salesRevenue: ["total sales", "sales revenue"],
  tradeOffer: ["trade offer"],
  specialDiscount: ["special discount"],
  specialTradeOffer: ["special trade offer"],
  transporter: ["transport payable", "transporter"],
  distributorDiscount: ["distributer discount", "distributor discount"],
  loanAccount: ["loan to staff", "loan account"],
  ebfAccount: [
    "ebf payable all members",
    "ebf payable",
    "employee benefit fund",
    "employees benefit fund",
    "employees benevolent fund",
    "provident fund",
    "ebf",
  ],
  ebfProfitExp: [
    "ebf expense (profit)",
    "ebf profit expense",
    "ebf profit exp",
    "ebf profit receivable",
    "ebf expense",
  ],
  badDebtAccount: [
    "staff bad debts",
    "bad debts for staff",
    "baddepts for staff",
    "bad debt account",
    "bad debts reserve",
    "bad debt",
    "bad debts",
  ],
};

const normalizeAccountName = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const scoreMatch = (accountName, matchName) => {
  const account = normalizeAccountName(accountName);
  const match = normalizeAccountName(matchName);
  if (!account || !match) return 0;
  if (account === match) return 1000 + match.length;
  if (account.startsWith(match)) return 800 + match.length;
  if (account.includes(match)) return 600 + match.length;
  if (match.includes(account) && account.length >= 3) return 400 + account.length;
  return 0;
};

/** Best Chart-of-Account id for a list of name hints (mirrors FE findAccountIdByName). */
export const findAccountIdByMatchNames = (accounts = [], matchNames = []) => {
  let best = null;
  let bestScore = 0;
  const names = Array.isArray(matchNames) ? matchNames : [];
  const list = Array.isArray(accounts) ? accounts : [];

  list.forEach((account) => {
    if (!account || account.softDelete) return;
    const name = account?.AccountName ?? account?.name ?? "";
    names.forEach((matchName) => {
      let score = scoreMatch(name, matchName);
      if (!score) return;
      if (String(account?.Stage ?? "") === "4") score += 50;
      if (account?.isActive === false) score -= 20;
      if (score > bestScore) {
        bestScore = score;
        best = account;
      }
    });
  });

  return best ? idOf(best._id ?? best) : null;
};

const firstAccountId = (doc, keys = []) => {
  if (!doc) return null;
  for (const key of keys) {
    const id = idOf(doc[key]);
    if (id) return id;
  }
  return null;
};

/** Merge legacy Client/Vendor/… into HRMS customers/vendors/… when modern key is empty. */
export const normalizeAdministrativeAccounts = (doc) => {
  if (!doc || typeof doc !== "object") return doc;
  const next = { ...doc };

  Object.entries(LEGACY_ADMIN_ACCOUNT_ALIASES).forEach(([modern, legacyKeys]) => {
    if (idOf(next[modern])) return;
    const fromLegacy = firstAccountId(doc, legacyKeys);
    if (fromLegacy) next[modern] = fromLegacy;
  });

  return next;
};

/** Resolve one admin control account id (modern key, then legacy aliases). */
export const resolveAdminAccountId = (admin, modernKey) => {
  if (!admin) return null;
  const aliases = LEGACY_ADMIN_ACCOUNT_ALIASES[modernKey] || [];
  return firstAccountId(admin, [modernKey, ...aliases]);
};

/**
 * Fill empty admin control accounts from Chart of Accounts by name
 * (same behaviour as FE Administrative form defaults).
 */
export const withCoaAccountFallbacks = (admin, accounts = [], keys = []) => {
  const next = admin && typeof admin === "object" ? { ...admin } : {};
  const wanted =
    Array.isArray(keys) && keys.length
      ? keys
      : Object.keys(ADMIN_ACCOUNT_MATCH_NAMES);

  wanted.forEach((key) => {
    if (resolveAdminAccountId(next, key)) return;
    const fromCoa = findAccountIdByMatchNames(
      accounts,
      ADMIN_ACCOUNT_MATCH_NAMES[key] || [],
    );
    if (fromCoa) next[key] = fromCoa;
  });

  return normalizeAdministrativeAccounts(next);
};
