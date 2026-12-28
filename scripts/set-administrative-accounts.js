/**
 * Match Administrative account fields to Chart of Accounts by name and save.
 * Writes modern HRMS keys + legacy aliases used by older posting code.
 * Usage: node scripts/set-administrative-accounts.js
 */
import "dotenv/config";
import mongoose from "mongoose";
import {
  findAccountIdByMatchNames,
  normalizeAdministrativeAccounts,
} from "../src/utils/administrativeAccounts.js";

const ACCOUNT_FIELDS = [
  {
    key: "finishedGoods",
    matchNames: [
      "finish goods",
      "finished goods",
      "finished good",
      "fg inventory",
      "stock in trade",
      "stock in hand",
      "inventory",
      "trading stock",
      "closing stock",
    ],
    legacy: ["finishedGoods"],
  },
  {
    key: "customers",
    matchNames: ["sundary debtor", "sundry debtor", "customers"],
    legacy: ["Client"],
  },
  {
    key: "vendors",
    matchNames: [
      "sundary creditors",
      "sundry creditors",
      "sundry creditor",
      "trade creditors",
      "accounts payable",
      "trade payables",
      "vendors",
      "creditors",
    ],
    legacy: ["Vendor"],
  },
  {
    key: "gst",
    matchNames: [
      "gst payabale",
      "gst payable",
      "sales tax payable",
      "input sales tax",
      "output sales tax",
      "sales tax",
      "gst",
    ],
    legacy: ["Gst"],
  },
  {
    key: "advanceTax",
    matchNames: ["advance tax u/s 236 g", "advance tax"],
    legacy: ["AdvanceTax"],
  },
  {
    key: "advanceTaxForSale",
    matchNames: ["advance tax for sale", "advance tax sale"],
    legacy: ["AdvanceTaxForSale"],
  },
  {
    key: "salesRevenue",
    matchNames: ["total sales", "sales revenue"],
    legacy: ["salesRevenue"],
  },
  {
    key: "purchaseDiscount",
    matchNames: ["purchase discount"],
    legacy: ["PurchaseDiscount"],
  },
  {
    key: "retailTradeOffers",
    matchNames: [
      "retaail trade offer",
      "retail trade offer",
      "retail trade offers",
    ],
    legacy: ["RetailTradeOffer"],
  },
  {
    key: "wholeSaleTradeOffers",
    matchNames: ["wholesale trade offer", "wholesale trade offers"],
    legacy: ["WholeSaleTradeOffer"],
  },
  { key: "tts", matchNames: ["tts"], legacy: ["TTS"] },
  {
    key: "retailPowerDrive",
    matchNames: ["retail power drive"],
    legacy: ["RetailPowerDrive"],
  },
  {
    key: "subDistributionPromotion",
    matchNames: ["sub distribution promotion"],
    legacy: ["SubDistributionPromotion"],
  },
  {
    key: "tradeOffer",
    matchNames: ["trade offer"],
    legacy: ["TradeOffer"],
  },
  {
    key: "specialTradeOffer",
    matchNames: ["special trade offer"],
    legacy: ["SpecialTO"],
  },
  {
    key: "distributorDiscount",
    matchNames: ["distributer discount", "distributor discount"],
    legacy: ["DitributerDiscount", "AdvanceDisCount"],
  },
  {
    key: "retailWholeSale",
    matchNames: ["retail whole sale", "retail wholesale"],
    legacy: ["RetailWholeSale"],
  },
  {
    key: "specialDiscount",
    matchNames: ["special discount"],
    legacy: ["SpecialDiscount"],
  },
  {
    key: "wholeSaleDeal",
    matchNames: ["whole sale deal", "wholesale deal"],
    legacy: ["WholeSaleDeal"],
  },
  {
    key: "hotZoneDrive",
    matchNames: ["hot zone drive"],
    legacy: ["HotZoneDrive"],
  },
  {
    key: "withholdingTax",
    matchNames: ["withholding tax deducted", "withholding tax"],
    legacy: ["WithholdingTax"],
  },
  {
    key: "transporter",
    matchNames: ["transport payable", "transporter"],
    legacy: ["TransporterPayable", "TransportExp"],
  },
  {
    key: "costOfGoodsSold",
    matchNames: ["cost of sales", "cost of goods sold"],
    legacy: ["COSTOFSALES"],
  },
  {
    key: "damageExpireClaim",
    matchNames: ["damage/expire claim", "damage expire claim"],
    legacy: ["DAMAGEEXPIRECLAIM"],
  },
  {
    key: "pettyCashAccount",
    matchNames: ["branch cash recovery", "petty cash account", "petty cash"],
    legacy: ["pettyCashAccount"],
  },
  {
    key: "differenceAccount",
    matchNames: ["rounding difference", "difference account"],
    legacy: ["DifferenceExpense"],
  },
  {
    key: "shortageAccount",
    matchNames: ["shortage account"],
    legacy: ["shortageAccount"],
  },
  {
    key: "unclaimedAccount",
    matchNames: ["unclaimed deposit slips", "unclaimed account"],
    legacy: ["UnclaimedAc"],
  },
  {
    key: "unrealizedAccount",
    matchNames: [
      "un-realize payment",
      "unrealize payment",
      "unrealized account",
    ],
    legacy: ["UnRealizeAc"],
  },
  {
    key: "advanceAccount",
    matchNames: ["advance salaries", "advance account"],
    legacy: ["advance"],
  },
  {
    key: "shortageAndAccessStock",
    matchNames: [
      "stock shortage/excess",
      "shortage and access stock",
      "shortage and excess stock",
    ],
    legacy: ["ShortageandAccessStock"],
  },
  {
    key: "loanAccount",
    matchNames: ["loan to staff", "loan account"],
    legacy: ["loan"],
  },
  {
    key: "ebfAccount",
    matchNames: [
      "ebf payable all members",
      "ebf payable",
      "ebf expense (profit)",
      "ebf profit receivable",
      "employee benefit fund",
      "employees benefit fund",
      "employees benevolent fund",
      "provident fund",
      "ebf",
    ],
    legacy: ["EbfProfitExp"],
  },
  {
    key: "badDebtAccount",
    matchNames: [
      "staff bad debts",
      "bad debts for staff",
      "baddepts for staff",
      "bad debt account",
      "bad debts reserve",
      "bad debt",
      "bad debts",
    ],
    legacy: ["BaddeptsForStaff"],
  },
];

const idOf = (value) => {
  if (!value) return "";
  if (typeof value === "object" && value._id) return String(value._id);
  return String(value);
};

const nameOf = (accountsById, id) => {
  const acc = accountsById.get(String(id));
  if (!acc) return String(id || "");
  return `${acc.AccountCode || ""} ${acc.AccountName || ""}`.trim();
};

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const accounts = await db
  .collection("chart-of-accounts")
  .find({ softDelete: { $ne: true } })
  .project({
    AccountName: 1,
    AccountCode: 1,
    Stage: 1,
    isActive: 1,
    softDelete: 1,
  })
  .toArray();

const accountsById = new Map(accounts.map((a) => [String(a._id), a]));

let admin = await db.collection("administratives").findOne({});
if (!admin) {
  const inserted = await db.collection("administratives").insertOne({
    cashAccountSeries: "10201",
    bankAccountSeries: "10202",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  admin = await db
    .collection("administratives")
    .findOne({ _id: inserted.insertedId });
}

admin = normalizeAdministrativeAccounts(admin);

const patch = {
  cashAccountSeries: admin.cashAccountSeries || "10201",
  bankAccountSeries: admin.bankAccountSeries || "10202",
  updatedAt: new Date(),
};

const report = [];

for (const field of ACCOUNT_FIELDS) {
  const matchedId = findAccountIdByMatchNames(accounts, field.matchNames);
  const prevId = idOf(admin[field.key]);
  if (matchedId) {
    const oid = new mongoose.Types.ObjectId(matchedId);
    patch[field.key] = oid;
    for (const legacyKey of field.legacy || []) {
      patch[legacyKey] = oid;
    }
    report.push({
      key: field.key,
      status: prevId === matchedId ? "kept" : prevId ? "updated" : "set",
      from: prevId ? nameOf(accountsById, prevId) : "",
      to: nameOf(accountsById, matchedId),
    });
  } else {
    report.push({
      key: field.key,
      status: prevId ? "no-match-kept" : "missing",
      from: prevId ? nameOf(accountsById, prevId) : "",
      to: "",
    });
  }
}

await db.collection("administratives").updateOne({ _id: admin._id }, { $set: patch });

console.log(
  JSON.stringify(
    {
      adminId: String(admin._id),
      accountsScanned: accounts.length,
      results: report,
      summary: {
        set: report.filter((r) => r.status === "set").length,
        updated: report.filter((r) => r.status === "updated").length,
        kept: report.filter((r) => r.status === "kept").length,
        missing: report.filter((r) => r.status === "missing").length,
        noMatchKept: report.filter((r) => r.status === "no-match-kept").length,
      },
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
