/**
 * Deep verify Costing Option A (non-distributor Co):
 * rebuild rates → recompute SI line costs → compare Co voucher TotalDebit.
 * Usage: node scripts/verify-costing-deep.js [storeId] [startDate] [endDate]
 */
import "dotenv/config";
import mongoose from "mongoose";
import { Voucher } from "../src/model/voucher.model.js";
import { OpeningInventory } from "../src/modules/setups/openings/openingInventory/openingInventory.model.js";
import { Sku } from "../src/modules/setups/productSetup/sku/sku.model.js";
import { PurchaseInvoice } from "../src/modules/transactions/purchaseInovice/purchaseInvoice.model.js";
import { SalesInvoice } from "../src/modules/transactions/saleInvoice/salesInvoice.model.js";
import {
  buildOpeningMap,
  buildProductMaps,
  buildVoucherLine,
  mergeOpeningAndPurchases,
  openingLineGrossValue,
  openingPerBoxRate,
} from "../src/modules/administrative/costing/costing.helpers.js";
import { toObjectId } from "../src/utils/objectId.js";

const STORE =
  process.argv[2] || "6854ed7af31562c89609436d";
const START = process.argv[3] || "2026-07-01";
const END = process.argv[4] || "2026-12-18";

const asDay = (value) => String(value || "").trim().slice(0, 10);
const postedStatusMatch = {
  $in: [true, "true", "True", "Post", "Posted", 1, "1"],
};

const storeFilter = (store) => {
  const objectId = toObjectId(store);
  return {
    Store: objectId ? { $in: [store, objectId] } : store,
  };
};

const dayRange = (field, startDate, endDate) => ({
  [field]: { $gte: asDay(startDate), $lte: asDay(endDate) },
});

const findOpeningInventoryForEndDate = async (endDate) => {
  const day = asDay(endDate);
  const doc = await OpeningInventory.findOne({
    DateStart: { $lte: day },
    DateEnd: { $gte: day },
  }).lean();
  if (!doc) throw new Error(`No Opening Inventory covering ${day}`);
  return doc;
};

const aggregatePurchases = async ({ fyStart, endDate, store }) => {
  const match = {
    ...dayRange("PurchaseInvoiceDate", fyStart, endDate),
    PostStatus: true,
    ...storeFilter(store),
  };
  return PurchaseInvoice.aggregate([
    { $match: match },
    { $unwind: "$PurchaseData" },
    {
      $group: {
        _id: {
          product: "$PurchaseData.product",
          Store: "$Store",
        },
        totalGrossAmount: {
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
        invoiceCount: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        product: "$_id.product",
        Store: "$_id.Store",
        totalGrossAmount: 1,
        totalBox: 1,
        invoiceCount: 1,
      },
    },
  ]);
};

const almostEqual = (a, b, eps = 0.02) => Math.abs(Number(a) - Number(b)) <= eps;

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("DB:", process.env.MONGO_URI);
  console.log("Store:", STORE, "| Range:", START, "→", END);

  const openingInventory = await findOpeningInventoryForEndDate(END);
  const fyStart = asDay(openingInventory.DateStart);
  const fyEnd = asDay(openingInventory.DateEnd);
  const inventoryData = Array.isArray(openingInventory.InvoetoryData)
    ? openingInventory.InvoetoryData
    : [];

  const { tpMap, nameToId } = await buildProductMaps(Sku);
  const openingMap = buildOpeningMap(inventoryData, STORE, tpMap);
  const purchaseRows = await aggregatePurchases({
    fyStart,
    endDate: END,
    store: STORE,
  });
  const rateMap = mergeOpeningAndPurchases(openingMap, purchaseRows);
  const rateCount = Object.keys(rateMap).length;

  // --- A) Spot-check Option A opening value on sample SKUs from UI ---
  const sampleNames = [
    "BP Bakeri Nankhatai 25.6g 12x18 Rs.20",
    "SP Prince Chocolate 57.0g 6x24 Rs.40",
    "SP Oreo Original 38.0g 10x24 Rs. 30",
    "T/P Belvita Bran 62g 12x6",
  ];
  const products = await Sku.find(
    { ProductName: { $in: sampleNames } },
    { ProductName: 1, TPPurchase: 1, OpeningRate: 1 },
  ).lean();
  const byName = Object.fromEntries(
    products.map((p) => [p.ProductName, p]),
  );

  console.log("\n=== A) Option A opening spot-check (store lines) ===");
  let openingOk = 0;
  let openingFail = 0;
  for (const name of sampleNames) {
    const sku = byName[name];
    if (!sku) {
      console.log(`MISS SKU name: ${name}`);
      openingFail += 1;
      continue;
    }
    const id = String(sku._id);
    const lines = inventoryData.filter(
      (row) =>
        String(row.product) === id && String(row.Store) === String(STORE),
    );
    const qty = lines.reduce(
      (s, row) => s + (Number(row.opneingQty ?? row.openingQty) || 0),
      0,
    );
    const expectedValue = lines.reduce(
      (s, row) => s + openingLineGrossValue(row, tpMap),
      0,
    );
    const rateInfo = rateMap[`${id}_${STORE}`];
    const tp = openingPerBoxRate(lines[0] || { product: id }, tpMap);
    const mapValue = rateInfo?.openingValue ?? 0;
    const mapRate = rateInfo?.ratePerBox ?? 0;
    const valueOk = almostEqual(expectedValue, mapValue, 0.05);
    console.log(
      [
        valueOk ? "OK" : "FAIL",
        name.slice(0, 36),
        `qty=${qty}`,
        `TP=${tp}`,
        `openVal=${Number(mapValue).toFixed(3)}`,
        `avgRate=${mapRate}`,
      ].join(" | "),
    );
    if (valueOk) openingOk += 1;
    else openingFail += 1;
  }

  // --- B) Recompute every SI Co cost vs stored Co voucher ---
  // Native collection — same as costing.service (legacy PostStatus strings).
  const salesInvoices = await SalesInvoice.collection
    .find({
      ...dayRange("SalesInvoiceDate", START, END),
      PostStatus: postedStatusMatch,
      ...storeFilter(STORE),
    })
    .project({
      SalesInvoice: 1,
      SalesInvoiceDate: 1,
      Store: 1,
      SalesData: 1,
    })
    .toArray();

  const discountMap = {}; // Distributor OFF
  let match = 0;
  let mismatch = 0;
  let missingVoucher = 0;
  let zeroCostWithLines = 0;
  const mismatches = [];
  const samples = [];

  for (const invoice of salesInvoices) {
    let expected = 0;
    let lineCount = 0;
    for (const item of invoice.SalesData || []) {
      const boxes = Number(item.totalBox) || Number(item.box) || 0;
      if (boxes) lineCount += 1;
      const line = buildVoucherLine(
        item.product,
        boxes,
        rateMap,
        invoice.Store,
        discountMap,
        nameToId,
      );
      expected += line.cost;
    }
    expected = Number(Number(expected).toFixed(4));

    const voucherNumber = `Co${invoice.SalesInvoice}`;
    const voucher = await Voucher.findOne({
      VoucherNumber: {
        $in: [voucherNumber, `CO${invoice.SalesInvoice}`],
      },
      VoucherType: "Co",
    })
      .select({ VoucherNumber: 1, TotalDebit: 1, TotalCredit: 1 })
      .lean();

    if (!voucher) {
      missingVoucher += 1;
      if (mismatches.length < 15) {
        mismatches.push({
          invoice: invoice.SalesInvoice,
          expected,
          actual: null,
          reason: "missing Co voucher",
        });
      }
      continue;
    }

    const actual = Number(voucher.TotalDebit) || 0;
    if (lineCount > 0 && expected === 0) zeroCostWithLines += 1;

    if (almostEqual(expected, actual, 0.02)) {
      match += 1;
      if (samples.length < 8) {
        samples.push({
          invoice: invoice.SalesInvoice,
          date: asDay(invoice.SalesInvoiceDate),
          expected,
          actual,
        });
      }
    } else {
      mismatch += 1;
      if (mismatches.length < 20) {
        mismatches.push({
          invoice: invoice.SalesInvoice,
          date: asDay(invoice.SalesInvoiceDate),
          expected,
          actual,
          diff: Number((actual - expected).toFixed(4)),
        });
      }
    }
  }

  // --- C) Rate map sanity: Bakeri rate vs UI 171.2293 ---
  const bakeri = byName["BP Bakeri Nankhatai 25.6g 12x18 Rs.20"];
  let bakeriRate = null;
  if (bakeri) {
    bakeriRate = rateMap[`${String(bakeri._id)}_${STORE}`]?.ratePerBox;
  }

  console.log("\n=== B) Co voucher deep match (Distributor OFF) ===");
  console.log(`FY opening: ${fyStart} → ${fyEnd}`);
  console.log(`Rate map keys: ${rateCount}`);
  console.log(`Posted SI in range: ${salesInvoices.length}`);
  console.log(`Match: ${match}`);
  console.log(`Mismatch: ${mismatch}`);
  console.log(`Missing Co voucher: ${missingVoucher}`);
  console.log(`Lines but cost 0: ${zeroCostWithLines}`);
  console.log("Sample matches:", JSON.stringify(samples, null, 2));
  if (mismatches.length) {
    console.log("Mismatches / issues:", JSON.stringify(mismatches, null, 2));
  }
  console.log(
    `\nBakeri Avg Rate (DB rebuild): ${bakeriRate} (UI was 171.2293)`,
  );

  const totalChecked = match + mismatch;
  const pct =
    totalChecked > 0 ? Number(((match / totalChecked) * 100).toFixed(2)) : 0;

  console.log("\n=== VERDICT ===");
  console.log(
    `Opening spot-check: ${openingOk} OK / ${openingFail} FAIL`,
  );
  console.log(
    `Co cost match: ${match}/${totalChecked} = ${pct}% (tolerance ±0.02)`,
  );

  const pass =
    openingFail === 0 &&
    mismatch === 0 &&
    missingVoucher === 0 &&
    salesInvoices.length > 0;

  console.log(pass ? "RESULT: PASS (deep verify OK)" : "RESULT: FAIL");
  await mongoose.disconnect();
  process.exit(pass ? 0 : 2);
}

main().catch(async (err) => {
  console.error(err);
  try {
    await mongoose.disconnect();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
