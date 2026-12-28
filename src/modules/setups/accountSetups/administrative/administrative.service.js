import { AdministrativeRepository } from "./administrative.repository.js";

const administrativeRepository = new AdministrativeRepository();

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
 * Empty account refs → "" for the client.
 * Keep populated account objects (and non-empty id strings) as-is.
 */
const withEmptyAccountStrings = (doc) => {
  if (!doc || typeof doc !== "object") return doc;
  const next = { ...doc };
  ACCOUNT_KEYS.forEach((key) => {
    const value = next[key];
    if (value == null) {
      next[key] = "";
      return;
    }
    if (typeof value === "object") return;
    if (String(value).trim() === "") next[key] = "";
  });
  return next;
};

/** Persist cleared accounts as "" (not null). */
const withEmptyAccountPayload = (body = {}) => {
  const next = { ...body };
  ACCOUNT_KEYS.forEach((key) => {
    if (!(key in next)) return;
    if (next[key] == null) next[key] = "";
    else next[key] = String(next[key]).trim();
  });
  return next;
};

export const fetchAdministrativeService = async () => {
  let data = await administrativeRepository.findOne();
  if (!data) {
    await administrativeRepository.create();
    data = await administrativeRepository.findOne();
  }
  return withEmptyAccountStrings(data);
};

export const updateAdministrativeService = async (body, userId) => {
  let existing = await administrativeRepository.findOne();
  if (!existing) {
    await administrativeRepository.create();
    existing = await administrativeRepository.findOne();
  }

  const payload = withEmptyAccountPayload(body);
  if ("advanceTax" in payload) payload.AdvanceTax = payload.advanceTax;
  if ("advanceTaxForSale" in payload) {
    payload.AdvanceTaxForSale = payload.advanceTaxForSale;
  }

  const data = await administrativeRepository.updateById(existing._id, {
    ...payload,
    updatedBy: userId,
  });
  return withEmptyAccountStrings(data);
};
