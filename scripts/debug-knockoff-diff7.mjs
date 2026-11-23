import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();
await mongoose.connect(
  process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.DB_URI ||
    process.env.DATABASE_URL,
);

const { DistrbutorInvoice } = await import(
  "../src/modules/distributor/saleInvoice/saleInvoice.model.js"
);

const asString = await DistrbutorInvoice.collection
  .find({ DitributorInvoiceCode: { $in: ["406193", "000132", 406193] } })
  .project({
    DitributorInvoiceCode: 1,
    Remaining: 1,
    RecivedAmount: 1,
    TotalAmount: 1,
    Distrbutor: 1,
  })
  .toArray();

const sample = asString.map((d) => ({
  code: d.DitributorInvoiceCode,
  codeType: typeof d.DitributorInvoiceCode,
  Remaining: d.Remaining,
  RecivedAmount: d.RecivedAmount,
  TotalAmount: d.TotalAmount,
  Distrbutor: String(d.Distrbutor || ""),
}));

console.log(JSON.stringify({ found: sample.length, sample }, null, 2));
await mongoose.disconnect();
