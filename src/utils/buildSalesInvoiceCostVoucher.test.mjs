import assert from "node:assert/strict";
import {
  buildSalesCostVoucherNumber,
} from "./voucherCode.js";
import { buildSalesInvoiceCostVoucher } from "./buildSalesInvoiceCostVoucher.js";

const store = "68821bd2f93ac76a141e26c1";
const product = "68821bd2f93ac76a141e26c2";
const admin = {
  finishedGoods: "68821ba4f93ac76a141e26b8",
  costOfGoodsSold: "688b0344699ab72a90c5eaf7",
};
const rateMap = {
  [`${product}_${store}`]: { ratePerBox: 10.5 },
};

assert.equal(buildSalesCostVoucherNumber("391"), "Co391");
assert.equal(buildSalesCostVoucherNumber("000391"), "Co000391");

const voucher = buildSalesInvoiceCostVoucher(
  {
    SalesInvoice: "391",
    SalesInvoiceDate: "2026-12-16",
    Store: store,
    SalesData: [
      { product, totalBox: 2 },
      { product, box: 1 },
    ],
  },
  admin,
  rateMap,
);

assert.equal(voucher.VoucherType, "Co");
assert.equal(voucher.VoucherNumber, "Co391");
assert.equal(voucher.VoucherDate, "2026-12-16");
assert.equal(voucher.Ref, "391");
assert.equal(voucher.TotalDebit, 31.5);
assert.equal(voucher.TotalCredit, 31.5);
assert.equal(voucher.VoucharData.length, 2);
assert.equal(String(voucher.VoucharData[0].Account), admin.finishedGoods);
assert.equal(voucher.VoucharData[0].Credit, 31.5);
assert.equal(voucher.VoucharData[0].Debit, 0);
assert.equal(String(voucher.VoucharData[1].Account), admin.costOfGoodsSold);
assert.equal(voucher.VoucharData[1].Debit, 31.5);
assert.equal(voucher.VoucharData[1].Credit, 0);
assert.equal(voucher.VoucharData[0].store, store);

let missingAdmin = false;
try {
  buildSalesInvoiceCostVoucher(
    {
      SalesInvoice: "1",
      SalesInvoiceDate: "2026-12-16",
      Store: store,
      SalesData: [{ product, totalBox: 1 }],
    },
    {},
    rateMap,
  );
} catch (error) {
  missingAdmin = true;
  assert.match(String(error.message), /Administrative|Finished Goods|Cost of Goods/i);
}
assert.equal(missingAdmin, true);

const zeroRate = buildSalesInvoiceCostVoucher(
  {
    SalesInvoice: "2",
    SalesInvoiceDate: "2026-12-16",
    Store: store,
    SalesData: [{ product, totalBox: 4 }],
  },
  admin,
  {},
);
assert.equal(zeroRate.TotalDebit, 0);
assert.equal(zeroRate.VoucherNumber, "Co2");

const tpFallback = buildSalesInvoiceCostVoucher(
  {
    SalesInvoice: "3",
    SalesInvoiceDate: "2026-12-16",
    Store: store,
    SalesData: [{ product, totalBox: 4 }],
  },
  admin,
  {},
  {},
  { [product]: 404.12 },
);
assert.equal(tpFallback.TotalDebit, 1616.48);
assert.equal(tpFallback.VoucherNumber, "Co3");

console.log("buildSalesInvoiceCostVoucher tests passed");
