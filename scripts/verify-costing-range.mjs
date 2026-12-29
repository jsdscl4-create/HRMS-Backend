import "dotenv/config";
import mongoose from "mongoose";

const startDate = "2026-07-01";
const endDate = "2026-12-14";
const posted = { $in: [true, "true", "True", "Post", "Posted", 1, "1"] };
const asDay = (v) => String(v || "").trim().slice(0, 10);
const rateKey = (p, s) => `${String(p)}_${String(s)}`;

const t0 = Date.now();
await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const opening = await db.collection("opening-inventories").findOne({
  DateStart: { $lte: endDate },
  DateEnd: { $gte: endDate },
});
if (!opening) {
  console.log(JSON.stringify({ verdict: ["FAIL: no opening inventory for endDate"], startDate, endDate }, null, 2));
  process.exit(1);
}
const fyStart = asDay(opening.DateStart);

const salesColl = db.collection("salesinvoices");
const returnsColl = db.collection("salesinvoicereturns");
const purchColl = db.collection("purchaseinvoices");
const voucherColl = db.collection("vouchers");
const distColl = db.collection("distrbutorinvoices");
const dcColl = db.collection("orderdcs");

console.log("counting...");

const [salesPosted, salesUnposted, returnsPosted, distInRange, dcDelivered, dcAll] =
  await Promise.all([
    salesColl.countDocuments({
      SalesInvoiceDate: { $gte: startDate, $lte: endDate },
      PostStatus: posted,
    }),
    salesColl.countDocuments({
      SalesInvoiceDate: { $gte: startDate, $lte: endDate },
      PostStatus: { $nin: [true, "true", "True", "Post", "Posted", 1, "1"] },
    }),
    returnsColl.countDocuments({
      SalesInvoiceReturnDate: { $gte: startDate, $lte: endDate },
      PostStatus: posted,
    }),
    distColl.countDocuments({
      InvoiceDate: { $gte: startDate, $lte: endDate },
    }),
    dcColl.countDocuments({
      DCDate: { $gte: startDate, $lte: endDate },
      PostStatus: { $in: ["Delivered", "Deliverd", "delivered", "deliverd"] },
    }),
    dcColl.countDocuments({
      DCDate: { $gte: startDate, $lte: endDate },
    }),
  ]);

console.log("coverage agg Co...");
const coCoverage = await salesColl
  .aggregate(
    [
      {
        $match: {
          SalesInvoiceDate: { $gte: startDate, $lte: endDate },
          PostStatus: posted,
        },
      },
      {
        $project: {
          SalesInvoice: 1,
          vn: { $concat: ["Co", { $toString: "$SalesInvoice" }] },
        },
      },
      {
        $lookup: {
          from: "vouchers",
          localField: "vn",
          foreignField: "VoucherNumber",
          as: "v",
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          withCo: {
            $sum: { $cond: [{ $gt: [{ $size: "$v" }, 0] }, 1, 0] },
          },
        },
      },
    ],
    { allowDiskUse: true },
  )
  .toArray();

console.log("coverage agg CoR...");
const corCoverage = await returnsColl
  .aggregate(
    [
      {
        $match: {
          SalesInvoiceReturnDate: { $gte: startDate, $lte: endDate },
          PostStatus: posted,
        },
      },
      {
        $project: {
          SalesReturnNumber: 1,
          vn: { $concat: ["CoR", { $toString: "$SalesReturnNumber" }] },
        },
      },
      {
        $lookup: {
          from: "vouchers",
          localField: "vn",
          foreignField: "VoucherNumber",
          as: "v",
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          withCor: {
            $sum: { $cond: [{ $gt: [{ $size: "$v" }, 0] }, 1, 0] },
          },
        },
      },
    ],
    { allowDiskUse: true },
  )
  .toArray();

console.log("coverage agg DCV...");
const dcvCoverage = await dcColl
  .aggregate(
    [
      {
        $match: {
          DCDate: { $gte: startDate, $lte: endDate },
          PostStatus: { $in: ["Delivered", "Deliverd", "delivered", "deliverd"] },
        },
      },
      {
        $project: {
          DCCode: 1,
          vn: { $concat: ["Dcv", { $toString: "$DCCode" }] },
        },
      },
      {
        $lookup: {
          from: "vouchers",
          localField: "vn",
          foreignField: "VoucherNumber",
          as: "v",
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          withDcv: {
            $sum: { $cond: [{ $gt: [{ $size: "$v" }, 0] }, 1, 0] },
          },
        },
      },
    ],
    { allowDiskUse: true },
  )
  .toArray();

const co = coCoverage[0] || { total: 0, withCo: 0 };
const cor = corCoverage[0] || { total: 0, withCor: 0 };
const dcv = dcvCoverage[0] || { total: 0, withDcv: 0 };

console.log("building rates...");
const openingMap = {};
for (const item of opening.InvoetoryData || []) {
  const key = rateKey(item.product, item.Store);
  const qty = Number(item.opneingQty ?? item.openingQty) || 0;
  const per =
    Number(item.opneingQtyValueExclGst ?? item.openingQtyValueExclGst) || 0;
  if (!openingMap[key])
    openingMap[key] = { qty: 0, value: 0, product: item.product, Store: item.Store };
  openingMap[key].qty += qty;
  openingMap[key].value += qty * per;
}

const purchAgg = await purchColl
  .aggregate(
    [
      {
        $match: {
          PurchaseInvoiceDate: { $gte: fyStart, $lte: endDate },
          PostStatus: true,
        },
      },
      { $unwind: "$PurchaseData" },
      {
        $group: {
          _id: { product: "$PurchaseData.product", Store: "$Store" },
          totalGross: {
            $sum: {
              $convert: {
                input: "$PurchaseData.GrossAmount",
                to: "double",
                onError: 0,
                onNull: 0,
              },
            },
          },
          totalBox: {
            $sum: {
              $convert: {
                input: "$PurchaseData.totalBox",
                to: "double",
                onError: 0,
                onNull: 0,
              },
            },
          },
        },
      },
    ],
    { allowDiskUse: true },
  )
  .toArray();

const rateMap = {};
for (const row of purchAgg) {
  const key = rateKey(row._id.product, row._id.Store);
  const open = openingMap[key] || { qty: 0, value: 0 };
  const combinedQty = open.qty + (row.totalBox || 0);
  const combinedValue = open.value + (row.totalGross || 0);
  rateMap[key] = {
    product: row._id.product,
    Store: row._id.Store,
    ratePerBox: combinedQty > 0 ? combinedValue / combinedQty : 0,
    combinedQty,
    combinedValue,
  };
}
for (const [key, open] of Object.entries(openingMap)) {
  if (rateMap[key] || !(open.qty > 0)) continue;
  rateMap[key] = {
    product: open.product,
    Store: open.Store,
    ratePerBox: open.value / open.qty,
    combinedQty: open.qty,
    combinedValue: open.value,
  };
}

const products = await db
  .collection("products")
  .find({}, { projection: { PurchaseDiscountPer: 1 } })
  .toArray();
const discMap = Object.fromEntries(
  products.map((p) => [String(p._id), Number(p.PurchaseDiscountPer) || 0]),
);

function getRate(product, store) {
  const direct = rateMap[rateKey(product, store)];
  if (direct?.ratePerBox > 0) return direct.ratePerBox;
  const pid = String(product);
  for (const [k, v] of Object.entries(rateMap)) {
    if ((k === pid || k.startsWith(pid + "_")) && v.ratePerBox > 0)
      return v.ratePerBox;
  }
  return 0;
}

console.log("amount samples...");
const sampleSales = await salesColl
  .aggregate(
    [
      {
        $match: {
          SalesInvoiceDate: { $gte: startDate, $lte: endDate },
          PostStatus: posted,
        },
      },
      { $sample: { size: 25 } },
      {
        $project: {
          SalesInvoice: 1,
          SalesInvoiceDate: 1,
          Store: 1,
          SalesData: 1,
        },
      },
    ],
    { allowDiskUse: true },
  )
  .toArray();

let matched = 0,
  mismatched = 0,
  missing = 0,
  zeroRateLines = 0;
const mismatches = [];
for (const inv of sampleSales) {
  let expected = 0;
  for (const line of inv.SalesData || []) {
    const boxes = Number(line.totalBox) || Number(line.box) || 0;
    const rate = getRate(line.product, inv.Store);
    if (!(rate > 0) && boxes > 0) zeroRateLines += 1;
    const disc = discMap[String(line.product)] || 0;
    const gross = rate * boxes;
    expected += gross - (gross / 100) * disc;
  }
  expected = Number(expected.toFixed(4));
  const voucher = await voucherColl.findOne({
    VoucherNumber: {
      $in: [`Co${inv.SalesInvoice}`, `CO${inv.SalesInvoice}`],
    },
  });
  if (!voucher) {
    missing += 1;
    mismatches.push({ invoice: inv.SalesInvoice, status: "MISSING" });
    continue;
  }
  const debit = Number(voucher.TotalDebit) || 0;
  const ok =
    Math.abs(debit - expected) < 0.05 &&
    Math.abs(debit - (Number(voucher.TotalCredit) || 0)) < 0.02;
  if (ok) matched += 1;
  else {
    mismatched += 1;
    mismatches.push({
      invoice: inv.SalesInvoice,
      expected,
      voucherDebit: debit,
      status: "MISMATCH",
    });
  }
}

const coPct = co.total ? Number(((co.withCo / co.total) * 100).toFixed(2)) : 0;
const corPct = cor.total
  ? Number(((cor.withCor / cor.total) * 100).toFixed(2))
  : 0;
const dcvPct = dcv.total
  ? Number(((dcv.withDcv / dcv.total) * 100).toFixed(2))
  : 0;

const verdict = [];
verdict.push(
  `Co coverage: ${co.withCo}/${co.total} (${coPct}%) posted sales have Co voucher`,
);
verdict.push(
  `CoR coverage: ${cor.withCor}/${cor.total} (${corPct}%) posted returns have CoR voucher`,
);
verdict.push(
  `DCV coverage: ${dcv.withDcv}/${dcv.total} (${dcvPct}%) delivered DCs have Dcv voucher`,
);
verdict.push(
  `Amount sample: ${matched} OK, ${mismatched} mismatch, ${missing} missing (of ${sampleSales.length})`,
);

if (coPct >= 99.9 && mismatched === 0 && missing === 0) {
  verdict.push("OVERALL: PASS for this range (coverage + amount samples)");
} else if (coPct >= 99) {
  verdict.push("OVERALL: MOSTLY PASS — check gaps below");
} else {
  verdict.push("OVERALL: GAPS — Create Costing may be incomplete for this range");
}

if (distInRange > 0) {
  verdict.push(
    `INFO: ${distInRange} distributor invoices in range (not Co — use For Distributor / DCV)`,
  );
}

console.log(
  JSON.stringify(
    {
      range: { startDate, endDate },
      financialYear: { start: fyStart, end: asDay(opening.DateEnd) },
      openingLines: (opening.InvoetoryData || []).length,
      rateProducts: Object.keys(rateMap).length,
      counts: {
        salesPosted,
        salesUnpostedOrOther: salesUnposted,
        returnsPosted,
        distributorInvoices: distInRange,
        deliveredDCs: dcDelivered,
        allDCs: dcAll,
      },
      coverage: {
        co: { have: co.withCo, total: co.total, pct: coPct },
        cor: { have: cor.withCor, total: cor.total, pct: corPct },
        dcv: { have: dcv.withDcv, total: dcv.total, pct: dcvPct },
      },
      amountSample: {
        size: sampleSales.length,
        matched,
        mismatched,
        missing,
        zeroRateLines,
        mismatches: mismatches.slice(0, 10),
      },
      elapsedMs: Date.now() - t0,
      verdict,
    },
    null,
    2,
  ),
);

await mongoose.disconnect();