import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

/** Stored as ObjectId hex string, or "" when cleared on Administrative. */
const accountRef = {
  type: String,
  trim: true,
  default: "",
  ref: REFS.chartOfAccount,
};

const administrativeSchema = new mongoose.Schema(
  {
    cashAccountSeries: { type: String, trim: true, default: "10201" },
    bankAccountSeries: { type: String, trim: true, default: "10202" },
    gst: accountRef,
    wholeSaleTradeOffers: accountRef,
    specialTradeOffer: accountRef,
    hotZoneDrive: accountRef,
    pettyCashAccount: accountRef,
    advanceAccount: accountRef,
    advanceTax: accountRef,
    advanceTaxForSale: accountRef,
    tts: accountRef,
    distributorDiscount: accountRef,
    withholdingTax: accountRef,
    differenceAccount: accountRef,
    shortageAndAccessStock: accountRef,
    finishedGoods: accountRef,
    salesRevenue: accountRef,
    retailPowerDrive: accountRef,
    retailWholeSale: accountRef,
    transporter: accountRef,
    shortageAccount: accountRef,
    loanAccount: accountRef,
    ebfAccount: accountRef,
    ebfProfitExp: accountRef,
    badDebtAccount: accountRef,
    customers: accountRef,
    purchaseDiscount: accountRef,
    subDistributionPromotion: accountRef,
    specialDiscount: accountRef,
    costOfGoodsSold: accountRef,
    unclaimedAccount: accountRef,
    vendors: accountRef,
    retailTradeOffers: accountRef,
    tradeOffer: accountRef,
    wholeSaleDeal: accountRef,
    damageExpireClaim: accountRef,
    unrealizedAccount: accountRef,
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.user,
      default: null,
    },
  },
  // Legacy JS-ERP uses plural "administratives" (default mongoose pluralization).
  { timestamps: true, collection: "administratives" },
);

export const Administrative = mongoose.model(
  "Administrative",
  administrativeSchema,
);
