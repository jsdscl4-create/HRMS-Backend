/**
 * Audit Co / RSO vouchers vs posted SI / returns.
 */
import "dotenv/config";
import mongoose from "mongoose";
import { Voucher } from "../src/model/voucher.model.js";
import { SalesInvoice } from "../src/modules/transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../src/modules/transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import { toObjectId } from "../src/utils/objectId.js";

const STORE = process.argv[2] || "6854ed7af31562c89609436d";
const START = process.argv[3] || "2026-07-01";
const END = process.argv[4] || "2026-12-18";

const posted = {
  $in: [true, "true", "True", "Post", "Posted", 1, "1"],
};

await mongoose.connect(process.env.MONGO_URI);
const oid = toObjectId(STORE);

const sis = await SalesInvoice.collection
  .find({
    SalesInvoiceDate: { $gte: START, $lte: END },
    PostStatus: posted,
    Store: { $in: [STORE, oid].filter(Boolean) },
  })
  .project({ SalesInvoice: 1 })
  .toArray();
const siSet = new Set(sis.map((s) => String(s.SalesInvoice)));

const returns = await SalesInvoiceReturn.collection
  .find({
    SalesInvoiceReturnDate: { $gte: START, $lte: END },
    PostStatus: posted,
    Store: { $in: [STORE, oid].filter(Boolean) },
  })
  .project({ SalesReturnNumber: 1 })
  .toArray();
const retSet = new Set(returns.map((r) => String(r.SalesReturnNumber)));

const startD = new Date(`${START}T00:00:00.000Z`);
const endD = new Date(`${END}T23:59:59.999Z`);

const cos = await Voucher.find({
  VoucherType: "Co",
  VoucherDate: { $gte: startD, $lte: endD },
  "VoucharData.store": { $in: [STORE, oid].filter(Boolean) },
})
  .select({ VoucherNumber: 1, TotalDebit: 1, VoucherDate: 1 })
  .lean();

let matched = 0;
let orphan = 0;
let orphanSum = 0;
let matchedSum = 0;
const orphanSamples = [];

for (const v of cos) {
  const num = String(v.VoucherNumber || "").replace(/^Co/i, "");
  if (siSet.has(num)) {
    matched += 1;
    matchedSum += Number(v.TotalDebit) || 0;
  } else {
    orphan += 1;
    orphanSum += Number(v.TotalDebit) || 0;
    if (orphanSamples.length < 8) {
      orphanSamples.push({
        vn: v.VoucherNumber,
        debit: v.TotalDebit,
        date: v.VoucherDate,
      });
    }
  }
}

const rsos = await Voucher.find({
  VoucherType: { $in: ["RSO", "CoR"] },
  VoucherDate: { $gte: startD, $lte: endD },
  "VoucharData.store": { $in: [STORE, oid].filter(Boolean) },
})
  .select({ VoucherNumber: 1, TotalDebit: 1, VoucherType: 1 })
  .lean();

let rsoOrphan = 0;
for (const v of rsos) {
  const num = String(v.VoucherNumber || "").replace(/^(RSO|CoR|COR)/i, "");
  if (!retSet.has(num)) rsoOrphan += 1;
}

console.log(
  JSON.stringify(
    {
      store: STORE,
      range: [START, END],
      postedSI: siSet.size,
      coVouchers: cos.length,
      coMatchedToSI: matched,
      coOrphan: orphan,
      matchedSum: Number(matchedSum.toFixed(2)),
      orphanSum: Number(orphanSum.toFixed(2)),
      returns: retSet.size,
      rsoVouchers: rsos.length,
      rsoOrphan,
      orphanSamples,
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
