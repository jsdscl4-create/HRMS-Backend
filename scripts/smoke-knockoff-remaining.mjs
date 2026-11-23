import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();
await mongoose.connect(
  process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.DB_URI ||
    process.env.DATABASE_URL,
);

const { knockoffRemainingService, knockoffRemainingLookupsService } =
  await import(
    "../src/modules/reports/accountReports/knockoffRemaining/knockoffRemaining.service.js"
  );

const result = await knockoffRemainingService({
  page: 1,
  limit: 5,
  sortBy: "voucherDate",
  sortDir: "asc",
});

const lookups = await knockoffRemainingLookupsService();

const sample = (result.rows || []).slice(0, 3).map((row) => ({
  voucherNumber: row.voucherNumber,
  clientName: row.clientName,
  clientCode: row.clientCode,
  openCredit: row.openCredit,
  creditOriginal: row.creditOriginal,
  remainOriginal: row.remainOriginal,
  check: Number(
    (Number(row.creditOriginal || 0) - Number(row.remainOriginal || 0)).toFixed(
      2,
    ),
  ),
}));

console.log(
  JSON.stringify(
    {
      total: result.total,
      totals: result.totals,
      lookups: {
        distributors: lookups.distributors?.length || 0,
        stores: lookups.stores?.length || 0,
      },
      sample,
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
