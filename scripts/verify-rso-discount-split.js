import "dotenv/config";
import mongoose from "mongoose";
import { Voucher } from "../src/model/voucher.model.js";
import { OpeningInventory } from "../src/modules/setups/openings/openingInventory/openingInventory.model.js";
import { Sku } from "../src/modules/setups/productSetup/sku/sku.model.js";
import { PurchaseInvoice } from "../src/modules/transactions/purchaseInovice/purchaseInvoice.model.js";
import { SalesInvoiceReturn } from "../src/modules/transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import {
  buildOpeningMap,
  buildProductMaps,
  buildVoucherLine,
  mergeOpeningAndPurchases,
} from "../src/modules/administrative/costing/costing.helpers.js";

const START = "2026-07-01";
const END = "2026-12-18";
const asDay = (v) => String(v || "").trim().slice(0, 10);
const almostEqual = (a, b) => Math.abs(Number(a) - Number(b)) <= 0.02;
const posted = {
  $in: [true, "true", "True", "Post", "Posted", 1, "1"],
};

await mongoose.connect(process.env.MONGO_URI);
const opening = await OpeningInventory.findOne({
  DateStart: { $lte: END },
  DateEnd: { $gte: END },
}).lean();
const fyStart = asDay(opening.DateStart);
const { discountMap, nameToId, tpMap } = await buildProductMaps(Sku);
const openingMap = buildOpeningMap(opening.InvoetoryData || [], undefined, tpMap);
const purchaseRows = await PurchaseInvoice.aggregate([
  {
    $match: {
      PurchaseInvoiceDate: { $gte: fyStart, $lte: END },
      PostStatus: true,
    },
  },
  { $unwind: "$PurchaseData" },
  {
    $group: {
      _id: { product: "$PurchaseData.product", Store: "$Store" },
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
const rateMap = mergeOpeningAndPurchases(openingMap, purchaseRows);

const returns = await SalesInvoiceReturn.collection
  .find({
    SalesInvoiceReturnDate: { $gte: START, $lte: END },
    PostStatus: posted,
  })
  .toArray();

let withDisc = 0;
let noDisc = 0;
let other = 0;
const otherRows = [];

for (const salesReturn of returns) {
  const returnNumber = salesReturn.SalesReturnNumber;
  const lines = salesReturn.SalesData || salesReturn.SalesReturnData || [];
  let expDisc = 0;
  let expNo = 0;
  for (const item of lines) {
    const boxes = Number(item.totalBox) || Number(item.box) || 0;
    expDisc += buildVoucherLine(
      item.product,
      boxes,
      rateMap,
      salesReturn.Store,
      discountMap,
      nameToId,
    ).cost;
    expNo += buildVoucherLine(
      item.product,
      boxes,
      rateMap,
      salesReturn.Store,
      {},
      nameToId,
    ).cost;
  }
  expDisc = Number(expDisc.toFixed(4));
  expNo = Number(expNo.toFixed(4));
  const voucher = await Voucher.findOne({
    VoucherNumber: `RSO${returnNumber}`,
  })
    .select({ TotalDebit: 1, updatedAt: 1 })
    .lean();
  const actual = Number(voucher?.TotalDebit) || 0;
  if (almostEqual(actual, expDisc)) withDisc += 1;
  else if (almostEqual(actual, expNo)) {
    noDisc += 1;
    otherRows.push({
      returnNumber,
      date: salesReturn.SalesInvoiceReturnDate,
      actual,
      expDisc,
      expNo,
      updatedAt: voucher?.updatedAt,
    });
  } else {
    other += 1;
    otherRows.push({
      returnNumber,
      date: salesReturn.SalesInvoiceReturnDate,
      actual,
      expDisc,
      expNo,
      kind: "other",
      updatedAt: voucher?.updatedAt,
    });
  }
}

console.log({
  returns: returns.length,
  matchWithDiscount: withDisc,
  matchNoDiscount: noDisc,
  other,
  noDiscountOrOther: otherRows,
});
await mongoose.disconnect();
