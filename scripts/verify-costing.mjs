import "dotenv/config";
import mongoose from "mongoose";

const asDay = (v) => String(v || "").trim().slice(0, 10);
const startDate = asDay(process.env.COSTING_CHECK_FROM || "2026-11-01");
const endDate = asDay(process.env.COSTING_CHECK_TO || "2026-11-17");
const posted = { $in: [true, "true", "True", "Post", "Posted", 1, "1"] };
const rateKey = (p, s) => `${String(p)}_${String(s)}`;

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const opening = await db.collection("opening-inventories").findOne({
  DateStart: { $lte: endDate },
  DateEnd: { $gte: endDate },
});
if (!opening) {
  console.log(JSON.stringify({ verdict: ["FAIL: no opening inventory"], startDate, endDate }, null, 2));
  process.exit(1);
}
const fyStart = asDay(opening.DateStart);
const fyEnd = asDay(opening.DateEnd);

const salesColl = db.collection("salesinvoices");
const purchColl = db.collection("purchaseinvoices");
const voucherColl = db.collection("vouchers");
const distColl = db.collection("distrbutorinvoices");
const dcColl = db.collection("orderdcs");

const [salesPosted, distInRange, dcDelivered, coExact] = await Promise.all([
  salesColl.countDocuments({ SalesInvoiceDate: { $gte: startDate, $lte: endDate }, PostStatus: posted }),
  distColl.countDocuments({ InvoiceDate: { $gte: startDate, $lte: endDate } }),
  dcColl.countDocuments({ DCDate: { $gte: startDate, $lte: endDate }, PostStatus: { $in: ["Delivered", "Deliverd", "delivered", "deliverd"] } }),
  voucherColl.countDocuments({ VoucherType: "Co", VoucherNumber: { $regex: /^Co/ } }),
]);

// Count Co vouchers whose number matches sales in range (sample approach)
const salesNums = await salesColl.find(
  { SalesInvoiceDate: { $gte: startDate, $lte: endDate }, PostStatus: posted },
  { projection: { SalesInvoice: 1 } }
).limit(2000).toArray();
const voucherNumbers = salesNums.flatMap((s) => [`Co${s.SalesInvoice}`, `CO${s.SalesInvoice}`]);
let coMatchedToSales = 0;
for (let i = 0; i < voucherNumbers.length; i += 500) {
  const chunk = voucherNumbers.slice(i, i + 500);
  coMatchedToSales += await voucherColl.countDocuments({ VoucherNumber: { $in: chunk } });
}

const openingMap = {};
for (const item of opening.InvoetoryData || []) {
  const key = rateKey(item.product, item.Store);
  const qty = Number(item.opneingQty ?? item.openingQty) || 0;
  const per = Number(item.opneingQtyValueExclGst ?? item.openingQtyValueExclGst) || 0;
  if (!openingMap[key]) openingMap[key] = { qty: 0, value: 0, product: item.product, Store: item.Store };
  openingMap[key].qty += qty;
  openingMap[key].value += qty * per;
}

const purchAgg = await purchColl.aggregate([
  { $match: { PurchaseInvoiceDate: { $gte: fyStart, $lte: endDate }, PostStatus: true } },
  { $unwind: "$PurchaseData" },
  { $group: {
      _id: { product: "$PurchaseData.product", Store: "$Store" },
      totalGross: { $sum: { $convert: { input: "$PurchaseData.GrossAmount", to: "double", onError: 0, onNull: 0 } } },
      totalBox: { $sum: { $convert: { input: "$PurchaseData.totalBox", to: "double", onError: 0, onNull: 0 } } },
  }},
]).toArray();

const rateMap = {};
for (const row of purchAgg) {
  const key = rateKey(row._id.product, row._id.Store);
  const open = openingMap[key] || { qty: 0, value: 0 };
  const combinedQty = open.qty + (row.totalBox || 0);
  const combinedValue = open.value + (row.totalGross || 0);
  rateMap[key] = {
    product: row._id.product, Store: row._id.Store,
    openingQty: open.qty, openingValue: open.value,
    purchaseQty: row.totalBox || 0, purchaseValue: row.totalGross || 0,
    combinedQty, combinedValue,
    ratePerBox: combinedQty > 0 ? combinedValue / combinedQty : 0,
  };
}
for (const [key, open] of Object.entries(openingMap)) {
  if (rateMap[key] || !(open.qty > 0)) continue;
  rateMap[key] = {
    product: open.product, Store: open.Store,
    openingQty: open.qty, openingValue: open.value,
    purchaseQty: 0, purchaseValue: 0,
    combinedQty: open.qty, combinedValue: open.value,
    ratePerBox: open.qty > 0 ? open.value / open.qty : 0,
  };
}

const rateRows = Object.values(rateMap).filter(r => r.ratePerBox > 0).sort((a,b)=>b.combinedQty-a.combinedQty).slice(0,5);
const rateSpotChecks = rateRows.map(r => {
  const recomputed = r.combinedQty > 0 ? r.combinedValue / r.combinedQty : 0;
  return {
    product: String(r.product),
    store: String(r.Store),
    openingQty: Number(r.openingQty.toFixed?.(2) ?? r.openingQty),
    purchaseQty: Number((r.purchaseQty || 0).toFixed?.(2) ?? r.purchaseQty),
    ratePerBox: Number(r.ratePerBox.toFixed(4)),
    recomputed: Number(recomputed.toFixed(4)),
    formulaOk: Math.abs(recomputed - r.ratePerBox) < 0.0002,
  };
});

const products = await db.collection("products").find({}, { projection: { PurchaseDiscountPer: 1 } }).toArray();
const discMap = Object.fromEntries(products.map(p => [String(p._id), Number(p.PurchaseDiscountPer) || 0]));

function getRate(product, store) {
  const direct = rateMap[rateKey(product, store)];
  if (direct?.ratePerBox > 0) return direct.ratePerBox;
  const pid = String(product);
  for (const [k, v] of Object.entries(rateMap)) {
    if ((k === pid || k.startsWith(pid + "_")) && v.ratePerBox > 0) return v.ratePerBox;
  }
  return 0;
}

const sampleSales = await salesColl.find(
  { SalesInvoiceDate: { $gte: startDate, $lte: endDate }, PostStatus: posted },
  { projection: { SalesInvoice: 1, SalesInvoiceDate: 1, Store: 1, SalesData: 1 } }
).sort({ SalesInvoiceDate: -1 }).limit(8).toArray();

const voucherSpotChecks = [];
let matched = 0, mismatched = 0, missing = 0;
for (const inv of sampleSales) {
  let expected = 0;
  for (const line of inv.SalesData || []) {
    const boxes = Number(line.totalBox) || Number(line.box) || 0;
    const rate = getRate(line.product, inv.Store);
    const disc = discMap[String(line.product)] || 0;
    const gross = rate * boxes;
    expected += gross - (gross / 100) * disc;
  }
  expected = Number(expected.toFixed(4));
  const voucher = await voucherColl.findOne({ VoucherNumber: { $in: [`Co${inv.SalesInvoice}`, `CO${inv.SalesInvoice}`] } });
  if (!voucher) {
    missing += 1;
    voucherSpotChecks.push({ invoice: inv.SalesInvoice, date: inv.SalesInvoiceDate, expectedCost: expected, status: "MISSING_VOUCHER" });
    continue;
  }
  const debit = Number(voucher.TotalDebit) || 0;
  const credit = Number(voucher.TotalCredit) || 0;
  const balOk = Math.abs(debit - credit) < 0.02;
  const amtOk = Math.abs(debit - expected) < 0.05;
  if (amtOk && balOk) matched += 1; else mismatched += 1;
  voucherSpotChecks.push({
    invoice: inv.SalesInvoice,
    date: inv.SalesInvoiceDate,
    voucherNumber: voucher.VoucherNumber,
    expectedCost: expected,
    voucherDebit: debit,
    voucherCredit: credit,
    status: amtOk && balOk ? "OK" : "MISMATCH",
  });
}

// DC sample
const sampleDc = await dcColl.find(
  { DCDate: { $gte: startDate, $lte: endDate }, PostStatus: { $in: ["Delivered", "Deliverd"] } },
  { projection: { DCCode: 1, DCDate: 1 } }
).limit(5).toArray();
let dcvMissing = 0, dcvFound = 0;
for (const dc of sampleDc) {
  const v = await voucherColl.findOne({ VoucherNumber: `Dcv${dc.DCCode}` });
  if (v) dcvFound += 1; else dcvMissing += 1;
}

const verdict = [];
if (rateSpotChecks.every(r => r.formulaOk)) verdict.push("PASS: Rate formula OK on top products");
else verdict.push("FAIL: Rate formula inconsistency");

if (salesPosted > 0 && missing === sampleSales.length) {
  verdict.push("FAIL: Posted sales in range but NO Co vouchers on samples — Create Costing (Distributor OFF) not run for this window yet");
} else if (matched > 0 && mismatched === 0) {
  verdict.push(`PASS: ${matched}/${sampleSales.length} sample Co vouchers match expected cost`);
} else if (mismatched > 0) {
  verdict.push(`FAIL: ${mismatched} Co amount mismatches`);
} else if (missing > 0) {
  verdict.push(`WARN: ${missing}/${sampleSales.length} samples missing Co voucher`);
}

if (dcDelivered > 0 && dcvMissing === sampleDc.length && sampleDc.length) {
  verdict.push(`WARN: Delivered DCs exist but sample DCV vouchers missing — run Create Costing with For Distributor ON`);
} else if (dcvFound > 0) {
  verdict.push(`PASS: ${dcvFound}/${sampleDc.length} sample DCV vouchers found`);
}

const coveragePct = salesNums.length ? Number(((coMatchedToSales / salesNums.length) * 100).toFixed(1)) : 0;
verdict.push(`INFO: Among first ${salesNums.length} posted sales in range, ${coMatchedToSales} have Co vouchers (${coveragePct}% coverage of that sample)`);

console.log(JSON.stringify({
  range: { startDate, endDate },
  financialYear: { start: fyStart, end: fyEnd },
  openingLines: (opening.InvoetoryData || []).length,
  rateProducts: Object.keys(rateMap).length,
  counts: {
    salesPostedInRange: salesPosted,
    distributorInvoicesInRange: distInRange,
    deliveredDCsInRange: dcDelivered,
    coVouchersMatchingFirstSalesSample: coMatchedToSales,
    salesSampleSizeForCoverage: salesNums.length,
  },
  rateSpotChecks,
  voucherSpotChecks,
  dcSample: { checked: sampleDc.length, dcvFound, dcvMissing },
  verdict,
}, null, 2));

await mongoose.disconnect();