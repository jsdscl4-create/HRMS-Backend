import { normalizeAdministrativeAccounts } from "../../../../utils/administrativeAccounts.js";
import { idHex as idOf } from "../../../../utils/objectId.js";
import { Administrative } from "./administrative.model.js";

const ACCOUNT_KEYS = [
  "gst",
  "wholeSaleTradeOffers",
  "specialTradeOffer",
  "hotZoneDrive",
  "pettyCashAccount",
  "advanceAccount",
  "advanceTax",
  "advanceTaxForSale",
  "tts",
  "distributorDiscount",
  "withholdingTax",
  "differenceAccount",
  "shortageAndAccessStock",
  "finishedGoods",
  "salesRevenue",
  "retailPowerDrive",
  "retailWholeSale",
  "transporter",
  "shortageAccount",
  "loanAccount",
  "ebfAccount",
  "ebfProfitExp",
  "badDebtAccount",
  "customers",
  "purchaseDiscount",
  "subDistributionPromotion",
  "specialDiscount",
  "costOfGoodsSold",
  "unclaimedAccount",
  "vendors",
  "retailTradeOffers",
  "tradeOffer",
  "wholeSaleDeal",
  "damageExpireClaim",
  "unrealizedAccount",
];

/**
 * Keep account fields as hex id strings (or "").
 * Avoid populate — failed populate was wiping saved ids to null.
 */
const withAccountIdStrings = (doc) => {
  if (!doc || typeof doc !== "object") return doc;
  const next = { ...doc };
  ACCOUNT_KEYS.forEach((key) => {
    const value = next[key];
    if (value == null || value === "") {
      next[key] = "";
      return;
    }
    next[key] = idOf(value) || "";
  });
  return next;
};

/** Human labels for COA delete / admin-usage errors. */
export const ADMINISTRATIVE_ACCOUNT_FIELD_LABELS = {
  gst: "GST",
  wholeSaleTradeOffers: "Wholesale Trade Offers",
  specialTradeOffer: "Special Trade Offer",
  hotZoneDrive: "Hot Zone Drive",
  pettyCashAccount: "Petty Cash Account",
  advanceAccount: "Advance Account",
  advanceTax: "Advance Tax",
  advanceTaxForSale: "Advance Tax For Sale",
  tts: "TTS",
  distributorDiscount: "Distributor Discount",
  withholdingTax: "Withholding Tax",
  differenceAccount: "Difference Account",
  shortageAndAccessStock: "Shortage and Access Stock",
  finishedGoods: "Finished Goods",
  salesRevenue: "Sales Revenue",
  retailPowerDrive: "Retail Power Drive",
  retailWholeSale: "Retail Wholesale",
  transporter: "Transporter",
  shortageAccount: "Shortage Account",
  loanAccount: "Loan Account",
  ebfAccount: "EBF Account",
  ebfProfitExp: "EBF Profit Exp",
  badDebtAccount: "Bad Debt Account",
  customers: "Customers",
  purchaseDiscount: "Purchase Discount",
  subDistributionPromotion: "Sub Distribution Promotion",
  specialDiscount: "Special Discount",
  costOfGoodsSold: "Cost of Goods Sold",
  unclaimedAccount: "Unclaimed Account",
  vendors: "Vendors",
  retailTradeOffers: "Retail Trade Offers",
  tradeOffer: "Trade Offer",
  wholeSaleDeal: "Wholesale Deal",
  damageExpireClaim: "Damage Expire Claim",
  unrealizedAccount: "Unrealized Account",
};

export class AdministrativeRepository {
  async create(data = {}) {
    const [created] = await Administrative.create([data]);
    return created;
  }

  async findOne() {
    const doc = await Administrative.findOne({}).lean();
    if (!doc) return null;
    return normalizeAdministrativeAccounts(withAccountIdStrings(doc));
  }

  /**
   * Modern (+ legacy-normalized) Administrative account keys that reference this COA id.
   * @returns {string[]} field keys e.g. ["finishedGoods", "gst"]
   */
  async findAccountFieldsInUse(accountId) {
    const want = idOf(accountId);
    if (!want) return [];
    const doc = await Administrative.findOne({}).lean();
    if (!doc) return [];
    const admin = normalizeAdministrativeAccounts(withAccountIdStrings(doc));
    return ACCOUNT_KEYS.filter((key) => idOf(admin?.[key]) === want);
  }

  async updateById(_id, data) {
    const doc = await Administrative.findByIdAndUpdate(_id, data, {
      returnDocument: "after",
      strict: false,
    }).lean();
    return normalizeAdministrativeAccounts(withAccountIdStrings(doc));
  }
}
