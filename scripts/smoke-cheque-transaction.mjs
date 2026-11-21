import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const uri =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  process.env.DB_URI ||
  process.env.DATABASE_URL;

if (!uri) {
  console.error("No Mongo URI in env");
  process.exit(1);
}

const { chequeTransactionService, chequeTransactionLookupsService } =
  await import(
    "../src/modules/reports/accountReports/chequeTransaction/chequeTransaction.service.js"
  );

await mongoose.connect(uri);

const base = {
  startDate: "2026-06-01",
  endDate: "2026-06-30",
  dateType: "ChqDate",
  status: "All",
  merge: false,
  page: 1,
  limit: 100,
};

const plain = await chequeTransactionService(base);
const merged = await chequeTransactionService({ ...base, merge: true });
const realize = await chequeTransactionService({
  ...base,
  dateType: "RealizeDate",
});
const lookups = await chequeTransactionLookupsService();

console.log(
  JSON.stringify(
    {
      plain: {
        total: plain.total,
        totalAmount: plain.totals.totalAmount,
        sample: plain.rows[0]
          ? {
              customerName: plain.rows[0].customerName,
              chqNumber: plain.rows[0].chqNumber,
              bank: plain.rows[0].bank,
              amount: plain.rows[0].amount,
              status: plain.rows[0].status,
            }
          : null,
      },
      merged: {
        total: merged.total,
        totalAmount: merged.totals.totalAmount,
      },
      realize: {
        total: realize.total,
        totalAmount: realize.totals.totalAmount,
      },
      lookups: {
        stores: lookups.stores?.length || 0,
        years: lookups.years?.length || 0,
      },
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
