import { normalizeAdministrativeAccounts } from "../../../../utils/administrativeAccounts.js";
import { Administrative } from "./administrative.model.js";

const populateAccounts = (query) =>
  query.populate([
    { path: "gst", select: "AccountName AccountCode Stage" },
    { path: "wholeSaleTradeOffers", select: "AccountName AccountCode Stage" },
    { path: "specialTradeOffer", select: "AccountName AccountCode Stage" },
    { path: "hotZoneDrive", select: "AccountName AccountCode Stage" },
    { path: "pettyCashAccount", select: "AccountName AccountCode Stage" },
    { path: "advanceAccount", select: "AccountName AccountCode Stage" },
    { path: "advanceTax", select: "AccountName AccountCode Stage" },
    { path: "tts", select: "AccountName AccountCode Stage" },
    { path: "distributorDiscount", select: "AccountName AccountCode Stage" },
    { path: "withholdingTax", select: "AccountName AccountCode Stage" },
    { path: "differenceAccount", select: "AccountName AccountCode Stage" },
    { path: "shortageAndAccessStock", select: "AccountName AccountCode Stage" },
    { path: "finishedGoods", select: "AccountName AccountCode Stage" },
    { path: "salesRevenue", select: "AccountName AccountCode Stage" },
    { path: "retailPowerDrive", select: "AccountName AccountCode Stage" },
    { path: "retailWholeSale", select: "AccountName AccountCode Stage" },
    { path: "transporter", select: "AccountName AccountCode Stage" },
    { path: "shortageAccount", select: "AccountName AccountCode Stage" },
    { path: "loanAccount", select: "AccountName AccountCode Stage" },
    { path: "ebfAccount", select: "AccountName AccountCode Stage" },
    { path: "ebfProfitExp", select: "AccountName AccountCode Stage" },
    { path: "badDebtAccount", select: "AccountName AccountCode Stage" },
    { path: "customers", select: "AccountName AccountCode Stage" },
    { path: "purchaseDiscount", select: "AccountName AccountCode Stage" },
    { path: "subDistributionPromotion", select: "AccountName AccountCode Stage" },
    { path: "specialDiscount", select: "AccountName AccountCode Stage" },
    { path: "costOfGoodsSold", select: "AccountName AccountCode Stage" },
    { path: "unclaimedAccount", select: "AccountName AccountCode Stage" },
    { path: "vendors", select: "AccountName AccountCode Stage" },
    { path: "retailTradeOffers", select: "AccountName AccountCode Stage" },
    { path: "tradeOffer", select: "AccountName AccountCode Stage" },
    { path: "wholeSaleDeal", select: "AccountName AccountCode Stage" },
    { path: "damageExpireClaim", select: "AccountName AccountCode Stage" },
    { path: "unrealizedAccount", select: "AccountName AccountCode Stage" },
  ]);

export class AdministrativeRepository {
  async create(data = {}) {
    const [created] = await Administrative.create([data]);
    return created;
  }

  async findOne() {
    const raw = await Administrative.collection.findOne({});
    if (!raw) return null;
    const populated = await populateAccounts(
      Administrative.findById(raw._id),
    ).lean();
    // Keep legacy Client/Vendor/… then map into customers/vendors/….
    return normalizeAdministrativeAccounts({
      ...raw,
      ...(populated || {}),
    });
  }

  async updateById(_id, data) {
    return await populateAccounts(
      Administrative.findByIdAndUpdate(_id, data, { new: true }),
    ).lean();
  }
}
