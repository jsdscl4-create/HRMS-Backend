import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const uri =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  process.env.DB_URI ||
  process.env.DATABASE_URL;

await mongoose.connect(uri);
const { chequeTransactionService } = await import(
  "../src/modules/reports/accountReports/chequeTransaction/chequeTransaction.service.js"
);

const base = {
  startDate: "2026-07-01",
  endDate: "2026-07-31",
  dateType: "ChqDate",
  status: "All",
  merge: false,
  page: 1,
  limit: 20,
};

const noStore = await chequeTransactionService(base);
const withPcl = await chequeTransactionService({
  ...base,
  storeId: "69589f74bad54ca7db54930c",
});

console.log(
  JSON.stringify(
    {
      noStore: {
        total: noStore.total,
        totalAmount: noStore.totals.totalAmount,
        stores: [...new Set(noStore.rows.map((r) => r.storeName || "(empty)"))],
        sample: noStore.rows.slice(0, 3).map((r) => ({
          customerName: r.customerName,
          chqNumber: r.chqNumber,
          amount: r.amount,
          storeId: r.storeId,
          storeName: r.storeName,
          status: r.status,
        })),
      },
      withPcl: {
        total: withPcl.total,
        totalAmount: withPcl.totals.totalAmount,
      },
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
