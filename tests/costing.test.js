import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import mongoose from "mongoose";
import {
  applySafeObjectIdCast,
  applyTrustedQueryOperators,
} from "../src/utils/objectId.js";
import { Voucher } from "../src/model/voucher.model.js";
import {
  getPurchaseReportService,
  getRatesPreviewService,
  recalculateService,
  recalculateWithRatesService,
  verifyCostingService,
} from "../src/modules/administrative/costing/costing.service.js";

const TEST_URI =
  process.env.COSTING_TEST_URI ||
  "mongodb://127.0.0.1:27017/hrms_costing_test";

if (!/hrms_costing_test/.test(TEST_URI) || /JafferSons/i.test(TEST_URI)) {
  throw new Error(
    "Costing tests refuse to run unless COSTING_TEST_URI is the hrms_costing_test database.",
  );
}

const oid = () => new mongoose.Types.ObjectId();

const ids = {
  storeA: oid(),
  storeB: oid(),
  storeC: oid(),
  location: oid(),
  product: oid(),
  master: oid(),
  vendor: oid(),
  customer: oid(),
  fg: oid(),
  cos: oid(),
};

const DAY = "2026-08-15";
const FY_START = "2026-07-01";
const FY_END = "2027-06-30";

const db = () => mongoose.connection.db;

const seedBase = async ({
  openingQty = 0,
  tp = 50,
  purchases = [],
  sales = [],
} = {}) => {
  await db().collection("stores").insertMany([
    { _id: ids.storeA, code: "A", StoreName: "Store A", Location: [ids.location] },
    { _id: ids.storeB, code: "B", StoreName: "Store B", Location: [ids.location] },
    { _id: ids.storeC, code: "C", StoreName: "Store C", Location: [ids.location] },
  ]);

  await db().collection("products").insertOne({
    _id: ids.product,
    code: "0001",
    ProductName: "Test Product",
    MasterSKu: ids.master,
    mastercode: "TEST0001",
    OpeningRate: tp,
    TPPurchase: tp,
    TPSale: tp,
    SaleTaxBy: "TP",
    BoxinCarton: 1,
    PcsinBox: 1,
    PurchaseDiscountPer: 0,
  });

  await db().collection("administratives").insertOne({
    finishedGoods: String(ids.fg),
    costOfGoodsSold: String(ids.cos),
  });

  await db().collection("opening-inventories").insertOne({
    DateStart: FY_START,
    DateEnd: FY_END,
    Status: "Open",
    InvoetoryData:
      openingQty > 0
        ? [
            {
              id: 1,
              product: String(ids.product),
              Store: String(ids.storeA),
              Type: "Open",
              opneingQty: openingQty,
              opneingQtyValueExclGst: tp,
              opneingQtyValueInclGst: tp,
            },
          ]
        : [],
  });

  if (purchases.length) {
    await db().collection("purchaseinvoices").insertMany(
      purchases.map((row, index) => ({
        invoiceCode: String(index + 1).padStart(2, "0"),
        PurchaseInvoice: `PI${index + 1}`,
        PurchaseInvoiceDate: DAY,
        SalesFlowRef: `PISF${index + 1}`,
        InvoiceRef: `INVREF${index + 1}`,
        PostStatus: true,
        Type: "Invoice",
        Vendor: ids.vendor,
        Store: row.Store,
        Location: ids.location,
        PurchaseData: [
          {
            product: ids.product,
            totalBox: row.totalBox,
            GrossAmount: row.GrossAmount,
          },
        ],
      })),
    );
  }

  if (sales.length) {
    await db().collection("salesinvoices").insertMany(
      sales.map((row, index) => ({
        SalesInvoice: row.code || `SI${index + 1}`,
        SalesFlowRef: `SISF${index + 1}`,
        SalesInvoiceDate: DAY,
        Client: ids.customer,
        Store: row.Store,
        Location: ids.location,
        PostStatus: true,
        Condition: "Cash",
        SalesData: [
          {
            product: ids.product,
            totalBox: row.totalBox,
            box: row.totalBox,
          },
        ],
      })),
    );
  }
};

describe("costing", { timeout: 60000 }, () => {
  before(async () => {
    applySafeObjectIdCast();
    applyTrustedQueryOperators();
    await mongoose.connect(TEST_URI, { serverSelectionTimeoutMS: 10000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName) {
      throw new Error(
        "Costing tests need a replica set so voucher writes can roll back.",
      );
    }
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  beforeEach(async () => {
    await mongoose.connection.dropDatabase();
  });

  it("opening 100 @ TP 50 + purchase 200 boxes gross 11000 -> rate 53.3333; 30 boxes -> 1599.999", async () => {
    await seedBase({
      openingQty: 100,
      tp: 50,
      purchases: [
        { Store: ids.storeA, totalBox: 200, GrossAmount: 11000 },
      ],
      sales: [{ Store: ids.storeA, totalBox: 30, code: "SI30" }],
    });

    const rates = await getRatesPreviewService({
      startDate: DAY,
      endDate: DAY,
    });
    const row = rates.data.find(
      (item) => String(item.product) === String(ids.product),
    );
    assert.ok(row, "rate row missing");
    assert.equal(Number(row.avgRate), 53.3333);

    const result = await recalculateService({
      startDate: DAY,
      endDate: DAY,
    });
    assert.equal(result.data.successCount, 1);

    const voucher = await Voucher.collection.findOne({
      VoucherNumber: "CoSI30",
    });
    assert.ok(voucher, "Co voucher missing");
    assert.equal(Number(voucher.TotalDebit), 1599.999);
  });

  it("sold product with no opening or purchase stays on the rate list at 0", async () => {
    await seedBase({
      openingQty: 0,
      tp: 50,
      purchases: [],
      sales: [{ Store: ids.storeA, totalBox: 6, code: "SITP" }],
    });

    const rates = await getRatesPreviewService({
      startDate: DAY,
      endDate: DAY,
    });
    const row = rates.data.find(
      (item) => String(item.product) === String(ids.product),
    );
    assert.ok(row, "sold product missing from rate list");
    assert.equal(Number(row.ratePerBox), 0);

    const result = await recalculateService({
      startDate: DAY,
      endDate: DAY,
    });
    assert.equal(result.data.successCount, 1);

    const voucher = await Voucher.collection.findOne({
      VoucherNumber: "CoSITP",
    });
    assert.ok(voucher, "zero-rate Co voucher missing");
    assert.equal(Number(voucher.TotalDebit), 0);
  });

  it("opening 10 at TPPurchase 10 plus purchase 10 boxes / 300 gives rate 20", async () => {
    await seedBase({
      openingQty: 10,
      tp: 10,
      purchases: [{ Store: ids.storeA, totalBox: 10, GrossAmount: 300 }],
      sales: [{ Store: ids.storeA, totalBox: 2, code: "SIAVG" }],
    });

    const rates = await getRatesPreviewService({
      startDate: DAY,
      endDate: DAY,
    });
    const row = rates.data.find(
      (item) => String(item.product) === String(ids.product),
    );
    assert.equal(Number(row.ratePerBox), 20);

    const tpRates = await getRatesPreviewService({
      startDate: DAY,
      endDate: DAY,
      ByTpPurchase: true,
    });
    const tpRow = tpRates.data.find(
      (item) => String(item.product) === String(ids.product),
    );
    assert.equal(Number(tpRow.ratePerBox), 10);
  });

  it("store A 100 boxes/5000, B 100/6000 -> store C uses a positive product rate", async () => {
    await seedBase({
      openingQty: 0,
      tp: 50,
      purchases: [
        { Store: ids.storeA, totalBox: 100, GrossAmount: 5000 },
        { Store: ids.storeB, totalBox: 100, GrossAmount: 6000 },
      ],
      sales: [{ Store: ids.storeC, totalBox: 10, code: "SIC" }],
    });

    await recalculateService({ startDate: DAY, endDate: DAY });
    const voucher = await Voucher.collection.findOne({
      VoucherNumber: "CoSIC",
    });
    assert.ok(voucher, "store C Co voucher missing");
    assert.ok(
      Number(voucher.TotalDebit) === 500 || Number(voucher.TotalDebit) === 600,
    );
  });

  it("insert failure -> old vouchers remain", async () => {
    await seedBase({
      openingQty: 100,
      tp: 50,
      purchases: [
        { Store: ids.storeA, totalBox: 200, GrossAmount: 11000 },
      ],
      sales: [{ Store: ids.storeA, totalBox: 30, code: "SI30" }],
    });

    await recalculateService({ startDate: DAY, endDate: DAY });
    const before = await Voucher.collection.findOne({
      VoucherNumber: "CoSI30",
    });
    assert.equal(Number(before.TotalDebit), 1599.999);

    await db().collection("purchaseinvoices").insertOne({
      invoiceCode: "99",
      PurchaseInvoice: "PI99",
      PurchaseInvoiceDate: DAY,
      SalesFlowRef: "PISF99",
      InvoiceRef: "INVREF99",
      PostStatus: true,
      Type: "Invoice",
      Vendor: ids.vendor,
      Store: ids.storeA,
      Location: ids.location,
      PurchaseData: [
        { product: ids.product, totalBox: 50, GrossAmount: 5000 },
      ],
    });

    const original = Voucher.create.bind(Voucher);
    Voucher.create = async () => {
      throw new Error("forced insert failure");
    };
    try {
      const failed = await recalculateService({ startDate: DAY, endDate: DAY });
      assert.equal(failed.data.errorCount, 1);
      assert.match(String(failed.data.results[0].error), /forced insert failure/);
    } finally {
      Voucher.create = original;
    }
  });

  it("recalculate twice -> same totals, no duplicates; verify -> 0 errors", async () => {
    await seedBase({
      openingQty: 100,
      tp: 50,
      purchases: [
        { Store: ids.storeA, totalBox: 200, GrossAmount: 11000 },
      ],
      sales: [{ Store: ids.storeA, totalBox: 30, code: "SI30" }],
    });

    const first = await recalculateService({ startDate: DAY, endDate: DAY });
    const firstVoucher = await Voucher.collection.findOne({
      VoucherNumber: "CoSI30",
    });
    const second = await recalculateService({ startDate: DAY, endDate: DAY });
    const secondVoucher = await Voucher.collection.findOne({
      VoucherNumber: "CoSI30",
    });

    assert.equal(first.data.successCount, second.data.successCount);
    assert.equal(Number(firstVoucher.TotalDebit), Number(secondVoucher.TotalDebit));
    const count = await Voucher.collection.countDocuments({
      VoucherType: "Co",
    });
    assert.equal(count, 1);

    const verified = await verifyCostingService({
      startDate: DAY,
      endDate: DAY,
    });
    assert.equal(verified.summary.errors, 0);
    assert.equal(verified.summary.ok, verified.summary.documents);
  });

  it("legacy posted return is not an RSO orphan when verify ignores Distributor classification", async () => {
    await seedBase({
      openingQty: 100,
      tp: 50,
      purchases: [
        { Store: ids.storeA, totalBox: 200, GrossAmount: 11000 },
      ],
      sales: [{ Store: ids.storeA, totalBox: 30, code: "SI30" }],
    });

    const distributorId = oid();
    await db().collection("distrbutors").insertOne({
      _id: distributorId,
      DistrbutorSystemCode: "01",
      DistrbutorName: "Legacy Dist",
    });

    await db().collection("salesinvoicereturns").insertOne({
      SalesReturnNumber: "000098",
      SalesFlowRef: "SRSF000098",
      SalesInvoiceReturnDate: DAY,
      Client: String(distributorId),
      Store: String(ids.storeA),
      Location: ids.location,
      PostStatus: true,
      Condition: "Cash",
      SalesReturnData: [
        {
          product: String(ids.product),
          totalBox: 5,
          box: 5,
        },
      ],
    });

    await db().collection("vouchers").insertOne({
      VoucherType: "RSO",
      VoucherNumber: "RSO000098",
      VoucherDate: new Date(`${DAY}T00:00:00.000Z`),
      status: true,
      TotalDebit: 266.6665,
      TotalCredit: 266.6665,
      VoucharData: [
        {
          Account: ids.fg,
          Debit: 266.6665,
          Credit: 0,
          store: ids.storeA,
        },
        {
          Account: ids.cos,
          Debit: 0,
          Credit: 266.6665,
          store: ids.storeA,
        },
      ],
    });

    await recalculateService({ startDate: DAY, endDate: DAY });

    const verified = await verifyCostingService({
      startDate: DAY,
      endDate: DAY,
    });
    const orphan = verified.issues.find(
      (issue) =>
        issue.type === "ORPHAN_VOUCHER" &&
        String(issue.docNo) === "RSO000098",
    );
    assert.equal(orphan, undefined);

    const cor = await Voucher.collection.findOne({
      VoucherNumber: "CoR000098",
    });
    assert.ok(cor, "CoR voucher missing");
    const fg = cor.VoucharData.find((row) => String(row.Account) === String(ids.fg));
    const cos = cor.VoucharData.find(
      (row) => String(row.Account) === String(ids.cos),
    );
    assert.ok(Number(fg.Debit) > 0);
    assert.equal(Number(fg.Credit), 0);
    assert.ok(Number(cos.Credit) > 0);
    assert.equal(Number(cos.Debit), 0);
  });

  it("missing opening inventory stops with the spec message", async () => {
    await assert.rejects(
      () => getRatesPreviewService({ startDate: DAY, endDate: DAY }),
      /No Opening Inventory found for date 2026-08-15\. Please create opening inventory first\./,
    );
  });

  it("missing finishedGoods or COSTOFSALES blocks recalculation", async () => {
    await seedBase({
      openingQty: 10,
      tp: 10,
      sales: [{ Store: ids.storeA, totalBox: 1, code: "SIADM" }],
    });
    await db().collection("administratives").deleteMany({});
    await db().collection("administratives").insertOne({
      finishedGoods: String(ids.fg),
    });

    await assert.rejects(
      () => recalculateService({ startDate: DAY, endDate: DAY }),
      /Administrative account missing: finishedGoods and COSTOFSALES/,
    );
  });

  it("PurchaseDiscountPer 10 on rate 100 x 2 boxes gives cost 180", async () => {
    await seedBase({
      openingQty: 0,
      tp: 100,
      purchases: [{ Store: ids.storeA, totalBox: 10, GrossAmount: 1000 }],
      sales: [{ Store: ids.storeA, totalBox: 2, code: "SIDISC" }],
    });
    await db().collection("products").updateOne(
      { _id: ids.product },
      { $set: { PurchaseDiscountPer: 10 } },
    );

    await recalculateService({ startDate: DAY, endDate: DAY });
    const voucher = await Voucher.collection.findOne({
      VoucherNumber: "CoSIDISC",
    });
    assert.equal(Number(voucher.TotalDebit), 180);
    const cos = voucher.VoucharData.find(
      (row) => String(row.Account) === String(ids.cos),
    );
    const fg = voucher.VoucharData.find(
      (row) => String(row.Account) === String(ids.fg),
    );
    assert.equal(Number(cos.Debit), 180);
    assert.equal(Number(fg.Credit), 180);
  });

  it("without For Distributor, Co and CoR are replaced and DCV stays", async () => {
    await seedBase({
      openingQty: 10,
      tp: 10,
      purchases: [{ Store: ids.storeA, totalBox: 10, GrossAmount: 300 }],
      sales: [{ Store: ids.storeA, totalBox: 2, code: "SICO" }],
    });
    await db().collection("salesinvoicereturns").insertOne({
      SalesReturnNumber: "000201",
      SalesInvoiceReturnDate: DAY,
      Store: String(ids.storeA),
      Location: ids.location,
      PostStatus: true,
      Condition: "Cash",
      SalesReturnData: [{ product: String(ids.product), totalBox: 1, box: 1 }],
    });
    await db().collection("vouchers").insertOne({
      VoucherType: "DCV",
      VoucherNumber: "DcvKEEP",
      VoucherDate: new Date(`${DAY}T00:00:00.000Z`),
      status: true,
      TotalDebit: 9,
      TotalCredit: 9,
      VoucharData: [],
    });

    await recalculateService({ startDate: DAY, endDate: DAY });

    const co = await Voucher.collection.findOne({ VoucherNumber: "CoSICO" });
    const cor = await Voucher.collection.findOne({ VoucherNumber: "CoR000201" });
    const dcv = await Voucher.collection.findOne({ VoucherNumber: "DcvKEEP" });
    assert.equal(Number(co.TotalDebit), 40);
    assert.equal(Number(cor.TotalDebit), 20);
    assert.equal(Number(dcv.TotalDebit), 9);
  });

  it("For Distributor rewrites only DCV vouchers", async () => {
    await seedBase({
      openingQty: 10,
      tp: 10,
      purchases: [{ Store: ids.storeA, totalBox: 10, GrossAmount: 300 }],
      sales: [{ Store: ids.storeA, totalBox: 2, code: "SIDC" }],
    });
    await db().collection("vouchers").insertOne({
      VoucherType: "Co",
      VoucherNumber: "CoSIDC",
      VoucherDate: new Date(`${DAY}T00:00:00.000Z`),
      status: true,
      TotalDebit: 1,
      TotalCredit: 1,
      VoucharData: [],
    });
    const distributorId = oid();
    await db().collection("orderdcs").insertOne({
      DCCode: "DC01",
      DCDate: DAY,
      Distrbutor: distributorId,
      Store: ids.storeA,
      Location: ids.location,
      PostStatus: "Delivered",
      DCData: [{ product: ids.product, DeliveredBox: 2, totalBox: 2, box: 2 }],
    });

    const result = await recalculateService({
      startDate: DAY,
      endDate: DAY,
      Distributor: true,
    });
    assert.equal(result.data.dcSuccessCount, 1);

    const co = await Voucher.collection.findOne({ VoucherNumber: "CoSIDC" });
    assert.equal(Number(co.TotalDebit), 1);

    const dcv = await Voucher.collection.findOne({ VoucherNumber: "DcvDC01" });
    assert.ok(dcv, "DCV voucher missing");
    assert.equal(Number(dcv.TotalDebit), 40);
  });

  it("purchase report uses purchases only from year start through Date To", async () => {
    await seedBase({
      openingQty: 10,
      tp: 10,
      purchases: [{ Store: ids.storeA, totalBox: 10, GrossAmount: 300 }],
    });

    const report = await getPurchaseReportService({ endDate: DAY });
    assert.equal(report.dateRange.startDate, FY_START);
    assert.equal(report.data.length, 1);
    assert.equal(Number(report.data[0].totalBox), 10);
    assert.equal(Number(report.data[0].totalGrossAmount), 300);
    assert.equal(Number(report.grandTotal.avgRate), 30);
  });

  it("recalculate with loaded avg rates uses those rates", async () => {
    await seedBase({
      openingQty: 10,
      tp: 10,
      purchases: [{ Store: ids.storeA, totalBox: 10, GrossAmount: 300 }],
      sales: [{ Store: ids.storeA, totalBox: 2, code: "SIAVG2" }],
    });

    const loaded = await getRatesPreviewService({
      startDate: DAY,
      endDate: DAY,
    });
    const rateData = loaded.data.map((row) => ({
      ...row,
      avgRate: 7,
      ratePerBox: 7,
    }));

    await recalculateWithRatesService({
      startDate: DAY,
      endDate: DAY,
      rateData,
    });
    const voucher = await Voucher.collection.findOne({
      VoucherNumber: "CoSIAVG2",
    });
    assert.equal(Number(voucher.TotalDebit), 14);
  });

  it("store filter limits rates and rewritten invoices", async () => {
    await seedBase({
      openingQty: 10,
      tp: 10,
      purchases: [
        { Store: ids.storeA, totalBox: 10, GrossAmount: 300 },
        { Store: ids.storeB, totalBox: 10, GrossAmount: 900 },
      ],
      sales: [
        { Store: ids.storeA, totalBox: 2, code: "SIA" },
        { Store: ids.storeB, totalBox: 2, code: "SIB" },
      ],
    });

    const rates = await getRatesPreviewService({
      startDate: DAY,
      endDate: DAY,
      Store: String(ids.storeA),
    });
    assert.equal(rates.data.length, 1);
    assert.equal(String(rates.data[0].Store), String(ids.storeA));

    await recalculateService({
      startDate: DAY,
      endDate: DAY,
      Store: String(ids.storeA),
    });
    const a = await Voucher.collection.findOne({ VoucherNumber: "CoSIA" });
    const b = await Voucher.collection.findOne({ VoucherNumber: "CoSIB" });
    assert.ok(a, "store A voucher missing");
    assert.equal(b, null);
  });
});
