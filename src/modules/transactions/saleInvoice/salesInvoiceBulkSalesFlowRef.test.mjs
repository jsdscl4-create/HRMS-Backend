import dotenv from "dotenv";
import mongoose from "mongoose";
import assert from "node:assert/strict";

dotenv.config();

const EXISTING_REF = "D0565INV3756201";

await mongoose.connect(process.env.MONGO_URI);
const { bulkCreateSalesInvoiceService } = await import(
  "./salesInvoice.service.js"
);
const col = mongoose.connection.collection("salesinvoices");
const existing = await col.findOne(
  { SalesFlowRef: EXISTING_REF },
  {
    projection: {
      Client: 1,
      Store: 1,
      Location: 1,
      OrderBooker: 1,
      SalesInvoiceDate: 1,
      SalesData: { $slice: 1 },
      createdBy: 1,
    },
  },
);

assert.ok(existing, `expected invoice ${EXISTING_REF} to already exist`);

const before = await col.countDocuments({ SalesFlowRef: EXISTING_REF });
const totalBefore = await col.countDocuments();

let thrown = null;
try {
  await bulkCreateSalesInvoiceService(
    {
      salesInvoices: [
        {
          Client: String(existing.Client),
          Store: String(existing.Store),
          Location: String(existing.Location),
          SalesInvoiceDate: existing.SalesInvoiceDate,
          SalesFlowRef: EXISTING_REF,
          OrderBooker: String(existing.OrderBooker),
          SalesData: [
            {
              product: String(existing.SalesData?.[0]?.product || ""),
              totalBox: Number(existing.SalesData?.[0]?.totalBox) || 1,
            },
          ],
          TotalAmount: 0,
        },
      ],
    },
    String(existing.createdBy || ""),
  );
} catch (error) {
  thrown = error;
}

const after = await col.countDocuments({ SalesFlowRef: EXISTING_REF });
const totalAfter = await col.countDocuments();

assert.equal(before, 1);
assert.equal(after, 1);
assert.equal(totalAfter, totalBefore);
assert.ok(thrown, "re-upload of an existing SalesFlowRef must fail");
assert.match(
  String(thrown.message || ""),
  /SalesFlowRef already exists/i,
);

await mongoose.disconnect();
console.log("salesInvoiceBulkSalesFlowRef.test.mjs passed");
process.exit(0);
