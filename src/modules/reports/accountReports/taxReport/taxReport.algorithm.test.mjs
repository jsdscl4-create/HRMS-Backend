import assert from "node:assert/strict";
import {
  buildTaxRows,
  qtyKg,
  sumTaxTotals,
} from "./taxReport.algorithm.js";

const product = {
  HSCODE: "2106.9000",
  SaleType: "Goods at standard rate",
  PcsinBox: 24,
  GRAM: 50,
};

const third = {
  HSCODE: "1905.9000",
  SaleType: "3rd Schedule Goods",
  PcsinBox: 12,
  GRAM: 100,
};

const products = new Map([
  ["p1", product],
  ["p2", third],
]);

const parties = new Map([
  [
    "c1",
    {
      name: "Buyer A",
      ntn: "123",
      cnic: "",
      registered: "0",
      province: "Sindh",
      address: "Karachi",
    },
  ],
  [
    "c2",
    {
      name: "Buyer B",
      ntn: "456",
      registered: "1",
      province: "Sindh",
      address: "Karachi",
    },
  ],
]);

assert.equal(qtyKg({ totalBox: 10 }, product), (24 * 10 * 50) / 1000);

const invoices = [
  {
    SalesFlowRef: "SI-1",
    SalesInvoiceDate: "2026-11-01",
    Client: "c1",
    SalesData: [
      {
        product: "p1",
        totalBox: 10,
        TotalValueExclGst: 1000,
        Gst: 220,
        TradeOffer: 100,
        AdvanceTax: 0,
        netAmunt: 1220,
      },
    ],
  },
  {
    SalesFlowRef: "SI-2",
    SalesInvoiceDate: "2026-11-02",
    Client: "c2",
    SalesData: [
      {
        product: "p2",
        totalBox: 5,
        TotalValueExclGst: 500,
        Gst: 90,
        TradeOffer: 0,
        AdvanceTax: 0,
        netAmunt: 590,
      },
    ],
  },
];

const rows = buildTaxRows(invoices, products, parties);
assert.equal(rows.length, 2);

const unreg = rows.find((r) => r.invoiceRefNo === "SI-1");
// base = 1000 - 100 = 900; rate = 220/900*100 ≈ 24.44 > 18
// baseValue = (220/rate)*100 = 900; salesTax = 900*18/100 = 162
// furtherTax = 220 - 162 = 58
// acctulFurtherTax = (162/18)*4 = 36
assert.ok(Math.abs(unreg.salesTaxApplicable - 162) < 0.01);
assert.ok(Math.abs(unreg.furtherTax - 58) < 0.01);
assert.ok(Math.abs(unreg.acctulFurtherTax - 36) < 0.01);
assert.ok(Math.abs(unreg.difrenceBetweenFurteherTax - 22) < 0.01);
assert.equal(unreg.discount, 100);
assert.equal(unreg.buyerRegistrationType, "Unregistered");

const thirdRow = rows.find((r) => r.invoiceRefNo === "SI-2");
assert.equal(thirdRow.salesTaxApplicable, 90);
assert.equal(thirdRow.furtherTax, 0);
assert.equal(thirdRow.acctulFurtherTax, 0);
assert.ok(Math.abs(thirdRow.fixedNotifiedValueOrRetailPrice - 500) < 0.01);

const totals = sumTaxTotals(rows);
assert.equal(totals.totalInvoices, 2);
assert.ok(totals.totalQty > 0);

// Rows with value but no GRAM (QTY=0) must still appear
const noGramProduct = {
  HSCODE: "2106.9000",
  SaleType: "Goods at standard rate",
  PcsinBox: 24,
};
const noGramRows = buildTaxRows(
  [
    {
      SalesFlowRef: "SI-3",
      SalesInvoiceDate: "2026-11-01",
      Client: "c1",
      SalesData: [
        {
          product: "p3",
          totalBox: 10,
          TotalValueExclGst: 500,
          Gst: 90,
          TradeOffer: 0,
          netAmunt: 590,
        },
      ],
    },
  ],
  new Map([["p3", noGramProduct]]),
  parties,
);
assert.equal(noGramRows.length, 1);
assert.equal(noGramRows[0].QTY, 0);
assert.equal(noGramRows[0].valueSalesExcludingST, 500);

console.log("taxReport.algorithm.test.mjs OK");
