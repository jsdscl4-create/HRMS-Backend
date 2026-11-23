import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();
await mongoose.connect(
  process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.DB_URI ||
    process.env.DATABASE_URL,
);

const { chequeTransactionService } = await import(
  "../src/modules/reports/accountReports/chequeTransaction/chequeTransaction.service.js"
);

const db = mongoose.connection.db;
const targetAmount = 4507254;
const targetChqs = ["10044704", "11157455", "1511493", "10044703"];

const variants = [];
for (const dateType of [
  "ChqDate",
  "RecOrRejectDate",
  "RealizeDate",
  "DepositOrReturn",
]) {
  for (const merge of [false, true]) {
    const result = await chequeTransactionService({
      startDate: "2026-07-01",
      endDate: "2026-07-31",
      dateType,
      status: "All",
      merge,
      page: 1,
      limit: 500,
    });
    variants.push({
      dateType,
      merge,
      total: result.total,
      totalAmount: result.totals.totalAmount,
      realized: result.totals.realizedCheques,
      bounced: result.totals.bouncedCheques,
      matchAmount: result.totals.totalAmount === targetAmount,
      matchCount: result.total === 7,
    });
  }
}

// Find the legacy cheque numbers in raw collection
const hits = [];
for (const name of ["customerchqreciveds", "customerchqreceiveds"]) {
  const docs = await db
    .collection(name)
    .find({
      $or: [
        { "grouped.chq": { $in: targetChqs } },
        { "grouped.items.chq": { $in: targetChqs } },
      ],
    })
    .project({
      code: 1,
      ChqDate: 1,
      Customer: 1,
      Store: 1,
      grouped: 1,
    })
    .toArray();
  for (const doc of docs) {
    for (const g of Array.isArray(doc.grouped) ? doc.grouped : [doc.grouped]) {
      if (!g) continue;
      hits.push({
        collection: name,
        code: doc.code,
        ChqDate: doc.ChqDate,
        Store: doc.Store,
        chq: g.chq,
        status: g.status || g.staus,
        RecOrRejectDate: g.RecOrRejectDate,
        RealizeDate: g.RealizeDate || g.RealizationDate,
        DepositOrReturn: g.DepositOrReturn,
        Bank: g.Bank,
        itemCount: Array.isArray(g.items) ? g.items.length : 0,
        amounts: (g.items || []).map((i) => i.Amount),
        invoices: (g.items || []).map((i) => i.Invoice),
        itemStores: (g.items || []).map((i) => i.StoreId || i.Store),
      });
    }
  }
}

// Also: what does legacy-like ChqDate without enrichment store filter look like raw?
const rawJul = await db.collection("customerchqreciveds").aggregate([
  { $match: { ChqDate: { $gte: "2026-07-01", $lte: "2026-07-31" } } },
  { $unwind: "$grouped" },
  { $unwind: "$grouped.items" },
  {
    $group: {
      _id: null,
      n: { $sum: 1 },
      amt: {
        $sum: {
          $convert: {
            input: "$grouped.items.Amount",
            to: "double",
            onError: 0,
            onNull: 0,
          },
        },
      },
    },
  },
]).toArray();

console.log(
  JSON.stringify(
    {
      target: { amount: targetAmount, cheques: 7 },
      variants,
      rawJulChqDate: rawJul[0] || null,
      hits: hits.slice(0, 15),
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
