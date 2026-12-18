/**
 * Delete orphan Co vouchers (no matching posted SI for same invoice# + store).
 * Dry-run by default. Pass --execute to delete.
 *
 * Usage:
 *   node scripts/cleanup-orphan-co.js [storeId|all] [start] [end] [--execute]
 */
import "dotenv/config";
import mongoose from "mongoose";
import { Voucher } from "../src/model/voucher.model.js";
import { SalesInvoice } from "../src/modules/transactions/saleInvoice/salesInvoice.model.js";
import { toObjectId } from "../src/utils/objectId.js";

const args = process.argv.slice(2);
const execute = args.includes("--execute");
const positional = args.filter((a) => a !== "--execute");
const storeArg = positional[0] || "6854ed7af31562c89609436d";
const START = positional[1] || "2026-07-01";
const END = positional[2] || "2026-12-18";
const STORE = storeArg === "all" || storeArg === "" ? "" : storeArg;

const posted = {
  $in: [true, "true", "True", "Post", "Posted", 1, "1"],
};

const asDay = (v) => String(v || "").trim().slice(0, 10);

const invoiceKey = (invoiceNo, storeId) =>
  `${String(invoiceNo)}__${String(storeId)}`;

await mongoose.connect(process.env.MONGO_URI);
console.log({
  mode: execute ? "EXECUTE DELETE" : "DRY-RUN",
  store: STORE || "ALL",
  range: [START, END],
});

const siMatch = {
  SalesInvoiceDate: { $gte: START, $lte: END },
  PostStatus: posted,
};
if (STORE) {
  const oid = toObjectId(STORE);
  siMatch.Store = { $in: [STORE, oid].filter(Boolean) };
}

const sis = await SalesInvoice.collection
  .find(siMatch)
  .project({ SalesInvoice: 1, Store: 1 })
  .toArray();

const validKeys = new Set();
for (const si of sis) {
  validKeys.add(invoiceKey(si.SalesInvoice, si.Store));
  // also string form of ObjectId store
  validKeys.add(invoiceKey(si.SalesInvoice, String(si.Store)));
}
console.log(`Posted SI in scope: ${sis.length} (keys ${validKeys.size})`);

const startD = new Date(`${START}T00:00:00.000Z`);
const endD = new Date(`${END}T23:59:59.999Z`);
const coMatch = {
  VoucherType: "Co",
  VoucherDate: { $gte: startD, $lte: endD },
};
if (STORE) {
  const oid = toObjectId(STORE);
  coMatch["VoucharData.store"] = { $in: [STORE, oid].filter(Boolean) };
}

const cos = await Voucher.find(coMatch)
  .select({ VoucherNumber: 1, TotalDebit: 1, VoucharData: 1, VoucherDate: 1 })
  .lean();

const orphanIds = [];
let orphanSum = 0;
let keep = 0;
let keepSum = 0;

for (const v of cos) {
  const num = String(v.VoucherNumber || "").replace(/^Co/i, "");
  const stores = [
    ...new Set(
      (v.VoucharData || [])
        .map((line) => String(line.store || "").trim())
        .filter(Boolean),
    ),
  ];
  const storeList = stores.length ? stores : [""];
  const isValid = storeList.some((storeId) =>
    validKeys.has(invoiceKey(num, storeId)),
  );
  if (isValid) {
    keep += 1;
    keepSum += Number(v.TotalDebit) || 0;
  } else {
    orphanIds.push(v._id);
    orphanSum += Number(v.TotalDebit) || 0;
  }
}

console.log({
  coScanned: cos.length,
  keep,
  keepSum: Number(keepSum.toFixed(2)),
  orphan: orphanIds.length,
  orphanSum: Number(orphanSum.toFixed(2)),
});

if (!execute) {
  console.log("Dry-run only. Re-run with --execute to delete orphans.");
  await mongoose.disconnect();
  process.exit(0);
}

const chunk = 500;
let deleted = 0;
for (let i = 0; i < orphanIds.length; i += chunk) {
  const slice = orphanIds.slice(i, i + chunk);
  const result = await Voucher.deleteMany({
    _id: { $in: slice },
    VoucherType: "Co",
  });
  deleted += result.deletedCount || 0;
  console.log(`Deleted ${deleted}/${orphanIds.length}`);
}

console.log(`Done. Deleted ${deleted} orphan Co vouchers.`);
await mongoose.disconnect();
