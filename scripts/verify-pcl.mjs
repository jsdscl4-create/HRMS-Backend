import "dotenv/config";
import mongoose from "mongoose";

const startDate = "2026-07-01";
const endDate = "2026-12-14";
const storeId = "69589f74bed54ca7db54930c"; // PCL
const storeOid = new mongoose.Types.ObjectId(storeId);
const posted = { $in: [true, "true", "True", "Post", "Posted", 1, "1"] };
const storeMatch = { $in: [storeId, storeOid] };
const asDay = (v) => String(v || "").trim().slice(0, 10);
const rateKey = (p, s) => `${String(p)}_${String(s)}`;

const t0 = Date.now();
await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const store = await db.collection("stores").findOne({ _id: storeOid });
const opening = await db.collection("opening-inventories").findOne({
  DateStart: { $lte: endDate },
  DateEnd: { $gte: endDate },
});
if (!opening) {
  console.log(JSON.stringify({ verdict: ["FAIL: no opening"] }, null, 2));
  process.exit(1);
}
const fyStart = asDay(opening.DateStart);

const salesColl = db.collection("salesinvoices");
const returnsColl = db.collection("salesinvoicereturns");
const purchColl = db.collection("purchaseinvoices");
const voucherColl = db.collection("vouchers");
const dcColl = db.collection("orderdcs");
const distColl = db.collection("distrbutorinvoices");

const salesFilter = {
  SalesInvoiceDate: { $gte: startDate, $lte: endDate },
  PostStatus: posted,
  Store: storeMatch,
};
const returnFilter = {
  SalesInvoiceReturnDate: { $gte: startDate, $lte: endDate },
  PostStatus: posted,
  Store: storeMatch,
};
const dcFilter = {
  DCDate: { $gte: startDate, $lte: endDate },
  PostStatus: { $in: ["Delivered", "Deliverd", "delivered", "deliverd"] },
  Store: storeMatch,
};

const [salesPosted, returnsPosted, dcDelivered, distInvoices] = await Promise.all([
  salesColl.countDocuments(salesFilter),
  returnsColl.countDocuments(returnFilter),
  dcColl.countDocuments(dcFilter),
  distColl.countDocuments({
    InvoiceDate: { $gte: startDate, $lte: endDate },
    Store: storeMatch,
  }),
]);

const coCoverage = await salesColl.aggregate([
  { $match: salesFilter },
  { $project: { SalesInvoice: 1, vn: { $concat: ["Co", { $toString: "$SalesInvoice" }] } } },
  { $lookup: { from: "vouchers", localField: "vn", foreignField: "VoucherNumber", as: "v" } },
  { $group: {
      _id: null,
      total: { $sum: 1 },
      withCo: { $sum: { $cond: [{ $gt: [{ $size: "$v" }, 0] }, 1, 0] } },
      zeroDebit: {
        $sum: {
          $cond: [
            {
              $and: [
                { $gt: [{ $size: "$v" }, 0] },
                {
                  $or: [
                    { $eq: [{ $arrayElemAt: ["$v.TotalDebit", 0] }, 0] },
                    { $eq: [{ $arrayElemAt: ["$v.TotalDebit", 0] }, null] },
                  ],
                },
              ],
            },
            1,
            0,
          ],
        },
      },
    } },
], { allowDiskUse: true }).toArray();

const corCoverage = await returnsColl.aggregate([
  { $match: returnFilter },
  { $project: { SalesReturnNumber: 1, vn: { $concat: ["CoR", { $toString: "$SalesReturnNumber" }] } } },
  { $lookup: { from: "vouchers", localField: "vn", foreignField: "VoucherNumber", as: "v" } },
  { $group: {
      _id: null,
      total: { $sum: 1 },
      withCor: { $sum: { $cond: [{ $gt: [{ $size: "$v" }, 0] }, 1, 0] } },
    } },
], { allowDiskUse: true }).toArray();

const dcvCoverage = await dcColl.aggregate([
  { $match: dcFilter },
  { $project: { DCCode: 1, vn: { $concat: ["Dcv", { $toString: "$DCCode" }] } } },
  { $lookup: { from: "vouchers", localField: "vn", foreignField: "VoucherNumber", as: "v" } },
  { $group: {
      _id: null,
      total: { $sum: 1 },
      withDcv: { $sum: { $cond: [{ $gt: [{ $size: "$v" }, 0] }, 1, 0] } },
    } },
], { allowDiskUse: true }).toArray();

const co = coCoverage[0] || { total: 0, withCo: 0, zeroDebit: 0 };
const cor = corCoverage[0] || { total: 0, withCor: 0 };
const dcv = dcvCoverage[0] || { total: 0, withDcv: 0 };

const openingMap = {};
for (const item of opening.InvoetoryData || []) {
  if (String(item.Store) !== storeId) continue;
  const key = rateKey(item.product, item.Store);
  const qty = Number(item.opneingQty ?? item.openingQty) || 0;
  const per = Number(item.opneingQtyValueExclGst ?? item.openingQtyValueExclGst) || 0;
  if (!openingMap[key]) openingMap[key] = { qty: 0, value: 0, product: item.product, Store: item.Store };
  openingMap[key].qty += qty;
  openingMap[key].value += qty * per;
}

const purchAgg = await purchColl.aggregate([
  { $match: {
      PurchaseInvoiceDate: { $gte: fyStart, $lte: endDate },
      PostStatus: true,
      Store: storeMatch,
  } },
  { $unwind: "$PurchaseData" },
  { $group: {
      _id: { product: "$PurchaseData.product", Store: "$Store" },
      totalGross: { $sum: { $convert: { input: "$PurchaseData.GrossAmount", to: "double", onError: 0, onNull: 0 } } },
      totalBox: { $sum: { $convert: { input: "$PurchaseData.totalBox", to: "double", onError: 0, onNull: 0 } } },
  } },
], { allowDiskUse: true }).toArray();

const rateMap = {};
for (const row of purchAgg) {
  const key = rateKey(row._id.product, row._id.Store);
  const open = openingMap[key] || { qty: 0, value: 0 };
  const combinedQty = open.qty + (row.totalBox || 0);
  const combinedValue = open.value + (row.totalGross || 0);
  rateMap[key] = {
    product: row._id.product, Store: row._id.Store,
    ratePerBox: combinedQty > 0 ? combinedValue / combinedQty : 0,
  };
}
for (const [key, open] of Object.entries(openingMap)) {
  if (rateMap[key] || !(open.qty > 0)) continue;
  rateMap[key] = {
    product: open.product, Store: open.Store,
    ratePerBox: open.value / open.qty,
  };
}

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

const sampleSize = Math.min(40, Math.max(co.total || 0, 1));
const sampleSales = (co.total || 0) > 0
  ? await salesColl.aggregate([
      { $match: salesFilter },
      { $sample: { size: Math.min(40, co.total) } },
      { $project: { SalesInvoice: 1, SalesInvoiceDate: 1, Store: 1, SalesData: 1 } },
    ], { allowDiskUse: true }).toArray()
  : [];

let matched = 0, mismatched = 0, missing = 0;
const bad = [];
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
  const voucher = await voucherColl.findOne({
    VoucherNumber: { $in: [`Co${inv.SalesInvoice}`, `CO${inv.SalesInvoice}`] },
  });
  if (!voucher) {
    missing += 1;
    bad.push({ invoice: inv.SalesInvoice, date: inv.SalesInvoiceDate, status: "MISSING" });
    continue;
  }
  const debit = Number(voucher.TotalDebit) || 0;
  const ok = Math.abs(debit - expected) < 0.05 && Math.abs(debit - (Number(voucher.TotalCredit) || 0)) < 0.02;
  if (ok) matched += 1;
  else {
    mismatched += 1;
    bad.push({
      invoice: inv.SalesInvoice,
      date: inv.SalesInvoiceDate,
      expected,
      voucherDebit: debit,
      status: debit === 0 ? "ZERO_DEBIT" : "MISMATCH",
    });
  }
}

const zeros = await salesColl.aggregate([
  { $match: salesFilter },
  { $project: {
      SalesInvoice: 1,
      SalesInvoiceDate: 1,
      totalBoxes: {
        $sum: {
          $map: {
            input: { $ifNull: ["$SalesData", []] },
            as: "l",
            in: { $convert: { input: "$$l.totalBox", to: "double", onError: 0, onNull: 0 } },
          },
        },
      },
      vn: { $concat: ["Co", { $toString: "$SalesInvoice" }] },
  }},
  { $lookup: { from: "vouchers", localField: "vn", foreignField: "VoucherNumber", as: "v" } },
  { $unwind: "$v" },
  { $match: { $or: [{ "v.TotalDebit": 0 }, { "v.TotalDebit": null }] } },
  { $project: { SalesInvoice: 1, SalesInvoiceDate: 1, totalBoxes: 1, TotalDebit: "$v.TotalDebit", updatedAt: "$v.updatedAt" } },
  { $limit: 15 },
], { allowDiskUse: true }).toArray();

const recent = await voucherColl.find({
  VoucherType: "Co",
  "VoucharData.store": storeMatch,
}).sort({ updatedAt: -1 }).limit(3).project({ VoucherNumber: 1, TotalDebit: 1, updatedAt: 1 }).toArray();

const coPct = co.total ? Number(((co.withCo / co.total) * 100).toFixed(2)) : 100;
const verdict = [];
verdict.push(`Store: ${store?.StoreName || "PCL"} (${store?.code || "?"})`);
verdict.push(`Co coverage: ${co.withCo}/${co.total} (${coPct}%)`);
verdict.push(`Co zero debit: ${co.zeroDebit || 0}`);
verdict.push(`CoR: ${cor.withCor}/${cor.total}`);
verdict.push(`DCV delivered: ${dcv.withDcv}/${dcv.total}`);
verdict.push(`Distributor invoices (not Co): ${distInvoices}`);
verdict.push(`Amount sample: ${matched} OK, ${mismatched} bad, ${missing} missing of ${sampleSales.length}`);

if (co.total === 0 && distInvoices > 0) {
  verdict.push("INFO: PCL pe posted SalesInvoice 0 — mostly distributor flow; check For Distributor / DCV");
} else if (coPct >= 99.9 && (co.zeroDebit || 0) === 0 && mismatched === 0 && missing === 0) {
  verdict.push("OVERALL: PASS");
} else if (coPct >= 99 && mismatched === 0 && missing === 0 && (co.zeroDebit || 0) < 20) {
  verdict.push("OVERALL: MOSTLY PASS — small zero-debit gaps");
} else if ((co.zeroDebit || 0) > 0 || coPct < 99) {
  verdict.push("OVERALL: GAPS — incomplete or zero-debit Co vouchers");
} else {
  verdict.push("OVERALL: CHECK NEEDED");
}

console.log(JSON.stringify({
  store: { id: storeId, name: store?.StoreName, code: store?.code },
  range: { startDate, endDate },
  financialYear: { start: fyStart, end: asDay(opening.DateEnd) },
  rateProductsForStore: Object.keys(rateMap).length,
  counts: { salesPosted, returnsPosted, dcDelivered, distributorInvoices: distInvoices },
  coverage: {
    co: { have: co.withCo, total: co.total, pct: coPct, zeroDebit: co.zeroDebit || 0 },
    cor: { have: cor.withCor, total: cor.total },
    dcv: { have: dcv.withDcv, total: dcv.total },
  },
  amountSample: { size: sampleSales.length, matched, mismatched, missing, bad: bad.slice(0, 12) },
  zeroDebitExamples: zeros,
  recentCoVouchers: recent.map(v => ({ number: v.VoucherNumber, debit: v.TotalDebit, updatedAt: v.updatedAt })),
  elapsedMs: Date.now() - t0,
  verdict,
}, null, 2));

await mongoose.disconnect();