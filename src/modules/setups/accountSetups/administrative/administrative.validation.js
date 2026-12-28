import z from "zod";

/** Valid ObjectId, or empty string (cleared account on Administrative). */
const objectIdOrEmpty = (label) =>
  z.preprocess(
    (value) => (value == null ? "" : value),
    z.union([
      z.literal(""),
      z
        .string({ message: `${label} is invalid!` })
        .trim()
        .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`),
    ]),
  );

const series = (label) =>
  z
    .string({ message: `${label} must be text` })
    .trim()
    .max(32, `${label} is too long`)
    .optional();

export const updateAdministrativeSchema = z
  .object({
    cashAccountSeries: series("Cash Account Series"),
    bankAccountSeries: series("Bank Account Series"),
    gst: objectIdOrEmpty("Gst"),
    wholeSaleTradeOffers: objectIdOrEmpty("WholeSale Trade Offers"),
    specialTradeOffer: objectIdOrEmpty("Special Trade Offer"),
    hotZoneDrive: objectIdOrEmpty("Hot Zone Drive"),
    pettyCashAccount: objectIdOrEmpty("Petty Cash Account"),
    advanceAccount: objectIdOrEmpty("Advance Account"),
    advanceTax: objectIdOrEmpty("Advance Tax"),
    advanceTaxForSale: objectIdOrEmpty("Advance Tax For Sale"),
    tts: objectIdOrEmpty("TTS"),
    distributorDiscount: objectIdOrEmpty("Distributor Discount"),
    withholdingTax: objectIdOrEmpty("Withholding Tax"),
    differenceAccount: objectIdOrEmpty("Difference Account"),
    shortageAndAccessStock: objectIdOrEmpty("Shortage and Access Stock"),
    finishedGoods: objectIdOrEmpty("Finished Goods"),
    salesRevenue: objectIdOrEmpty("Sales Revenue"),
    retailPowerDrive: objectIdOrEmpty("Retail Power Drive"),
    retailWholeSale: objectIdOrEmpty("Retail Whole Sale"),
    transporter: objectIdOrEmpty("Transporter"),
    shortageAccount: objectIdOrEmpty("Shortage Account"),
    loanAccount: objectIdOrEmpty("Loan Account"),
    ebfAccount: objectIdOrEmpty("EBF Account"),
    ebfProfitExp: objectIdOrEmpty("EBF Profit Exp"),
    badDebtAccount: objectIdOrEmpty("Bad Debt Account"),
    customers: objectIdOrEmpty("Customers"),
    purchaseDiscount: objectIdOrEmpty("Purchase Discount"),
    subDistributionPromotion: objectIdOrEmpty("Sub Distribution Promotion"),
    specialDiscount: objectIdOrEmpty("Special Discount"),
    costOfGoodsSold: objectIdOrEmpty("Cost of Goods Sold"),
    unclaimedAccount: objectIdOrEmpty("Unclaimed Account"),
    vendors: objectIdOrEmpty("Vendors"),
    retailTradeOffers: objectIdOrEmpty("Retail Trade Offers"),
    tradeOffer: objectIdOrEmpty("Trade Offer"),
    wholeSaleDeal: objectIdOrEmpty("Whole Sale Deal"),
    damageExpireClaim: objectIdOrEmpty("DAMAGE EXPIRE CLAIM"),
    unrealizedAccount: objectIdOrEmpty("Unrealized Account"),
  })
  .strict();
