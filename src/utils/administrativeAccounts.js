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
  shortageAccount: ["shortageAccount"],
  salesRevenue: ["salesRevenue"],
  finishedGoods: ["finishedGoods"],
  pettyCashAccount: ["pettyCashAccount"],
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
