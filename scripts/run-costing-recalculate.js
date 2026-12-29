/**
 * Run costing recalculate via service (no HTTP auth).
 * Usage: node scripts/run-costing-recalculate.js [start] [end] [store|all] [--distributor]
 */
import "dotenv/config";
import mongoose from "mongoose";
import { recalculateService } from "../src/modules/administrative/costing/costing.service.js";

const args = process.argv.slice(2);
const distributor = args.includes("--distributor");
const positional = args.filter((a) => a !== "--distributor");
const startDate = positional[0] || "2026-07-01";
const endDate = positional[1] || "2026-12-18";
const storeArg = positional[2] || "all";
const Store = storeArg === "all" || storeArg === "" ? undefined : storeArg;

await mongoose.connect(process.env.MONGO_URI);
console.log({
  startDate,
  endDate,
  Store: Store || "(ALL)",
  Distributor: distributor,
});

const result = await recalculateService({
  startDate,
  endDate,
  Store,
  Distributor: distributor,
});

console.log(result.message);
console.log(
  JSON.stringify(
    {
      productsProcessed: result.data?.productsProcessed,
      successCount: result.data?.successCount,
      corSuccessCount: result.data?.corSuccessCount,
      dcSuccessCount: result.data?.dcSuccessCount,
      errorCount: result.data?.errorCount,
      corErrorCount: result.data?.corErrorCount,
      dcErrorCount: result.data?.dcErrorCount,
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
