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

const all = await chequeTransactionService({
  startDate: "2026-07-01",
  endDate: "2026-07-31",
  dateType: "ChqDate",
  status: "All",
  merge: false,
  page: 1,
  limit: 1000,
});

const emptyStore = all.rows.filter((r) => !r.storeId && !r.storeName);
const unrealized = all.rows.filter(
  (r) =>
    String(r.invoice || "").toLowerCase() === "unrealized" ||
    String(r.salesFlowRef || "").toLowerCase() === "unrealized",
);
const emptyAndUnrealized = all.rows.filter(
  (r) =>
    !r.storeId &&
    !r.storeName &&
    (String(r.invoice || "").toLowerCase() === "unrealized" ||
      String(r.salesFlowRef || "").toLowerCase() === "unrealized"),
);

const sum = (rows) =>
  rows.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);

const targetChqs = new Set([
  "10044704",
  "11157455",
  "10044703",
  "000000200029842",
  "1511493",
  "1511494",
  "00000287473",
]);

// From image amounts - identify exact 7
const byAmount = all.rows.filter((r) =>
  [64, 1, 507189, 1000000, 2000000].includes(Number(r.amount)),
);

const matchLegacyLook = all.rows.filter((r) =>
  ["10044704", "11157455", "1511493", "1511494"].includes(String(r.chqNumber)),
);

console.log(
  JSON.stringify(
    {
      all: { total: all.total, amount: all.totals.totalAmount },
      emptyStore: { n: emptyStore.length, amount: sum(emptyStore) },
      unrealized: { n: unrealized.length, amount: sum(unrealized) },
      emptyAndUnrealized: {
        n: emptyAndUnrealized.length,
        amount: sum(emptyAndUnrealized),
        realized: emptyAndUnrealized.filter((r) =>
          ["realize", "clear"].includes(String(r.status).toLowerCase()),
        ).length,
        rows: emptyAndUnrealized.map((r) => ({
          customerName: r.customerName,
          chq: r.chqNumber,
          amount: r.amount,
          status: r.status,
          salesFlowRef: r.salesFlowRef,
          bank: r.bank,
          chqDate: r.chqDate,
        })),
      },
      matchLegacyLook: matchLegacyLook.map((r) => ({
        customerName: r.customerName,
        chq: r.chqNumber,
        amount: r.amount,
        storeId: r.storeId,
        storeName: r.storeName,
        status: r.status,
        salesFlowRef: r.salesFlowRef,
        bank: r.bank,
      })),
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
