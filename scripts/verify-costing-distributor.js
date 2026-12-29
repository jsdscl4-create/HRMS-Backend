/**
 * Deep verify Distributor costing: DCV + RSO with PurchaseDiscountPer.
 * Usage: node scripts/verify-costing-distributor.js [storeId|all] [startDate] [endDate]
 */
import "dotenv/config";
import mongoose from "mongoose";
import { Voucher } from "../src/model/voucher.model.js";
import { OpeningInventory } from "../src/modules/setups/openings/openingInventory/openingInventory.model.js";
import { Sku } from "../src/modules/setups/productSetup/sku/sku.model.js";
import { PurchaseInvoice } from "../src/modules/transactions/purchaseInovice/purchaseInvoice.model.js";
import { OrderDc } from "../src/modules/distributor/deliveryChallan/deliveryChallan.model.js";
import { SalesInvoiceReturn } from "../src/modules/transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import {
  buildOpeningMap,
  buildProductMaps,
  buildVoucherLine,
  mergeOpeningAndPurchases,
  lineCostFromRate,
  getRateInfo,
} from "../src/modules/administrative/costing/costing.helpers.js";
import { toObjectId } from "../src/utils/objectId.js";

const storeArg = process.argv[2] || "all";
const START = process.argv[3] || "2026-07-01";
const END = process.argv[4] || "2026-12-18";
const STORE = storeArg === "all" || storeArg === "" ? "" : storeArg;

const asDay = (value) => String(value || "").trim().slice(0, 10);
const postedStatusMatch = {
  $in: [true, "true", "True", "Post", "Posted", 1, "1"],
};
const dcCostingStatuses = { $in: ["Invoiced", "invoiced"] };

const storeFilter = (store) => {
  const text = String(store || "").trim();
  if (!text) return {};
  const objectId = toObjectId(text);
  return {
    Store: objectId ? { $in: [text, objectId] } : text,
  };
};

const dayRange = (field, startDate, endDate) => ({
  [field]: { $gte: asDay(startDate), $lte: asDay(endDate) },
});

const almostEqual = (a, b, eps = 0.02) =>
  Math.abs(Number(a) - Number(b)) <= eps;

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

const summarize = (label, { match, mismatch, missing, samples, mismatches }) => {
  const total = match + mismatch;
  const pct = total > 0 ? Number(((match / total) * 100).toFixed(2)) : 0;
  console.log(`\n=== ${label} ===`);
  console.log(`Match: ${match}`);
  console.log(`Mismatch: ${mismatch}`);
  console.log(`Missing voucher: ${missing}`);
  console.log(`Pct: ${pct}%`);
  console.log("Samples:", JSON.stringify(samples, null, 2));
  if (mismatches.length) {
    console.log("Mismatches:", JSON.stringify(mismatches, null, 2));
  }
  return { match, mismatch, missing, pct, total };
};

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("DB:", process.env.MONGO_URI);
  console.log("Store:", STORE || "(ALL)", "| Range:", START, "→", END);

  const openingInventory = await findOpeningInventoryForEndDate(END);
  const fyStart = asDay(openingInventory.DateStart);
  const inventoryData = Array.isArray(openingInventory.InvoetoryData)
    ? openingInventory.InvoetoryData
    : [];

  const { discountMap, nameToId, tpMap } = await buildProductMaps(Sku);
  const openingMap = buildOpeningMap(
    inventoryData,
    STORE || undefined,
    tpMap,
  );
  const purchaseRows = await aggregatePurchases({
    fyStart,
    endDate: END,
    store: STORE || undefined,
  });
  const rateMap = mergeOpeningAndPurchases(openingMap, purchaseRows);

  const discProducts = Object.entries(discountMap).filter(
    ([key, val]) => !key.includes(" ") && Number(val) > 0,
  ).length;
  console.log(
    `Rate keys: ${Object.keys(rateMap).length} | SKUs with discount>0: ~${discProducts}`,
  );

  // Discount sanity: pick one rate row with disc>0 and show before/after
  let discountDemo = null;
  for (const [key, info] of Object.entries(rateMap)) {
    const productId = String(info.product || key.split("_")[0]);
    const disc = Number(discountMap[productId]) || 0;
    if (disc > 0 && Number(info.ratePerBox) > 0) {
      const raw = lineCostFromRate(info.ratePerBox, 10, 0).cost;
      const withDisc = lineCostFromRate(info.ratePerBox, 10, disc).cost;
      discountDemo = {
        productId,
        rate: info.ratePerBox,
        discPct: disc,
        cost10BoxesNoDisc: raw,
        cost10BoxesWithDisc: withDisc,
      };
      break;
    }
  }
  console.log("Discount demo (10 boxes):", discountDemo);

  // --- DCV ---
  const dcs = await OrderDc.collection
    .find({
      ...dayRange("DCDate", START, END),
      PostStatus: dcCostingStatuses,
      ...storeFilter(STORE),
    })
    .project({ DCCode: 1, DCDate: 1, Store: 1, DCData: 1 })
    .toArray();

  let dcvMatch = 0;
  let dcvMismatch = 0;
  let dcvMissing = 0;
  let dcvWithDiscountApplied = 0;
  const dcvSamples = [];
  const dcvMismatches = [];

  for (const dc of dcs) {
    let expected = 0;
    let expectedNoDisc = 0;
    for (const item of dc.DCData || []) {
      const boxes =
        Number(item.DeliveredBox) ||
        Number(item.totalBox) ||
        Number(item.box) ||
        0;
      const withDisc = buildVoucherLine(
        item.product,
        boxes,
        rateMap,
        dc.Store,
        discountMap,
        nameToId,
      );
      const noDisc = buildVoucherLine(
        item.product,
        boxes,
        rateMap,
        dc.Store,
        {},
        nameToId,
      );
      expected += withDisc.cost;
      expectedNoDisc += noDisc.cost;
      if (withDisc.discountPercentage > 0 && boxes > 0) {
        dcvWithDiscountApplied += 1;
      }
    }
    expected = Number(Number(expected).toFixed(4));
    expectedNoDisc = Number(Number(expectedNoDisc).toFixed(4));

    const voucherNumber = `Dcv${dc.DCCode}`;
    const voucher = await Voucher.findOne({
      VoucherNumber: voucherNumber,
      VoucherType: "DCV",
    })
      .select({ TotalDebit: 1, VoucherNumber: 1 })
      .lean();

    if (!voucher) {
      dcvMissing += 1;
      if (dcvMismatches.length < 15) {
        dcvMismatches.push({
          dcCode: dc.DCCode,
          expected,
          actual: null,
          reason: "missing DCV",
        });
      }
      continue;
    }

    const actual = Number(voucher.TotalDebit) || 0;
    if (almostEqual(expected, actual, 0.02)) {
      dcvMatch += 1;
      if (dcvSamples.length < 6) {
        dcvSamples.push({
          dcCode: dc.DCCode,
          date: asDay(dc.DCDate),
          expected,
          expectedNoDisc,
          actual,
          discountEffect: Number((expectedNoDisc - expected).toFixed(4)),
        });
      }
    } else {
      dcvMismatch += 1;
      if (dcvMismatches.length < 20) {
        dcvMismatches.push({
          dcCode: dc.DCCode,
          date: asDay(dc.DCDate),
          expected,
          expectedNoDisc,
          actual,
          diff: Number((actual - expected).toFixed(4)),
        });
      }
    }
  }

  const dcvSummary = summarize("DCV deep match (Distributor ON)", {
    match: dcvMatch,
    mismatch: dcvMismatch,
    missing: dcvMissing,
    samples: dcvSamples,
    mismatches: dcvMismatches,
  });
  console.log(`DC lines that used discount>0: ${dcvWithDiscountApplied}`);
  console.log(`Invoiced DCs in scope: ${dcs.length}`);

  // --- RSO (returns) ---
  const returns = await SalesInvoiceReturn.collection
    .find({
      ...dayRange("SalesInvoiceReturnDate", START, END),
      PostStatus: postedStatusMatch,
      ...storeFilter(STORE),
    })
    .project({
      SalesReturnNumber: 1,
      SalesInvoiceReturnDate: 1,
      Store: 1,
      SalesData: 1,
      SalesReturnData: 1,
    })
    .toArray();

  let rsoMatch = 0;
  let rsoMismatch = 0;
  let rsoMissing = 0;
  const rsoSamples = [];
  const rsoMismatches = [];

  for (const salesReturn of returns) {
    const returnNumber = salesReturn.SalesReturnNumber;
    let expected = 0;
    const lines = salesReturn.SalesData || salesReturn.SalesReturnData || [];
    for (const item of lines) {
      const boxes = Number(item.totalBox) || Number(item.box) || 0;
      const line = buildVoucherLine(
        item.product,
        boxes,
        rateMap,
        salesReturn.Store,
        discountMap,
        nameToId,
      );
      expected += line.cost;
    }
    expected = Number(Number(expected).toFixed(4));

    const voucher = await Voucher.findOne({
      VoucherNumber: {
        $in: [`RSO${returnNumber}`, `CoR${returnNumber}`, `COR${returnNumber}`],
      },
    })
      .select({ TotalDebit: 1, VoucherNumber: 1, VoucherType: 1 })
      .lean();

    if (!voucher) {
      rsoMissing += 1;
      if (rsoMismatches.length < 15) {
        rsoMismatches.push({
          returnNumber,
          expected,
          actual: null,
          reason: "missing RSO",
        });
      }
      continue;
    }

    const actual = Number(voucher.TotalDebit) || 0;
    if (almostEqual(expected, actual, 0.02)) {
      rsoMatch += 1;
      if (rsoSamples.length < 6) {
        rsoSamples.push({
          returnNumber,
          voucher: voucher.VoucherNumber,
          date: asDay(salesReturn.SalesInvoiceReturnDate),
          expected,
          actual,
        });
      }
    } else {
      rsoMismatch += 1;
      if (rsoMismatches.length < 20) {
        rsoMismatches.push({
          returnNumber,
          voucher: voucher.VoucherNumber,
          expected,
          actual,
          diff: Number((actual - expected).toFixed(4)),
        });
      }
    }
  }

  const rsoSummary = summarize("RSO deep match (Distributor ON)", {
    match: rsoMatch,
    mismatch: rsoMismatch,
    missing: rsoMissing,
    samples: rsoSamples,
    mismatches: rsoMismatches,
  });
  console.log(`Posted returns in scope: ${returns.length}`);

  // If ALL didn't match counts 1757/68, try CBL01 only for hint
  if (STORE === "" && (dcs.length !== 1757 || returns.length !== 68)) {
    console.log(
      `\nNote: scope ALL found DCs=${dcs.length}, returns=${returns.length} (UI said 1757 / 68).`,
    );
  }

  const pass =
    dcvSummary.mismatch === 0 &&
    dcvSummary.missing === 0 &&
    rsoSummary.mismatch === 0 &&
    rsoSummary.missing === 0 &&
    dcvSummary.total > 0;

  console.log("\n=== VERDICT ===");
  console.log(
    `DCV: ${dcvSummary.match}/${dcvSummary.total} = ${dcvSummary.pct}%`,
  );
  console.log(
    `RSO: ${rsoSummary.match}/${rsoSummary.total} = ${rsoSummary.pct}%`,
  );
  console.log(pass ? "RESULT: PASS (distributor deep verify OK)" : "RESULT: FAIL");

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
