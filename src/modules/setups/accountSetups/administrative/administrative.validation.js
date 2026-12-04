import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is invalid!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`)
    .nullable()
    .optional();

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
    gst: objectId("Gst"),
    wholeSaleTradeOffers: objectId("WholeSale Trade Offers"),
    specialTradeOffer: objectId("Special Trade Offer"),
    hotZoneDrive: objectId("Hot Zone Drive"),
    pettyCashAccount: objectId("Petty Cash Account"),
    advanceAccount: objectId("Advance Account"),
    advanceTax: objectId("Advance Tax"),
    tts: objectId("TTS"),
    distributorDiscount: objectId("Distributor Discount"),
    withholdingTax: objectId("Withholding Tax"),
    differenceAccount: objectId("Difference Account"),
    shortageAndAccessStock: objectId("Shortage and Access Stock"),
    finishedGoods: objectId("Finished Goods"),
    salesRevenue: objectId("Sales Revenue"),
    retailPowerDrive: objectId("Retail Power Drive"),
    retailWholeSale: objectId("Retail Whole Sale"),
    transporter: objectId("Transporter"),
    shortageAccount: objectId("Shortage Account"),
    loanAccount: objectId("Loan Account"),
    ebfAccount: objectId("EBF Account"),
    ebfProfitExp: objectId("EBF Profit Exp"),
    badDebtAccount: objectId("Bad Debt Account"),
    customers: objectId("Customers"),
    purchaseDiscount: objectId("Purchase Discount"),
    subDistributionPromotion: objectId("Sub Distribution Promotion"),
    specialDiscount: objectId("Special Discount"),
    costOfGoodsSold: objectId("Cost of Goods Sold"),
    unclaimedAccount: objectId("Unclaimed Account"),
    vendors: objectId("Vendors"),
    retailTradeOffers: objectId("Retail Trade Offers"),
    tradeOffer: objectId("Trade Offer"),
    wholeSaleDeal: objectId("Whole Sale Deal"),
    damageExpireClaim: objectId("DAMAGE EXPIRE CLAIM"),
    unrealizedAccount: objectId("Unrealized Account"),
  })
  .strict();
