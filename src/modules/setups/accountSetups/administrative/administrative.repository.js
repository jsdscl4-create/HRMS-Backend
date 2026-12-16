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

  async updateById(_id, data) {
    const doc = await Administrative.findByIdAndUpdate(_id, data, {
      new: true,
    }).lean();
    return normalizeAdministrativeAccounts(withAccountIdStrings(doc));
  }
}
