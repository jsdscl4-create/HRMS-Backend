import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../src/config/db.js";
import { OrderBooker } from "../src/modules/setups/customerSetups/orderBooker/orderBooker.model.js";
import { Vendor } from "../src/modules/setups/productSetup/vendor/vendor.model.js";
import { buildMasterCode } from "../src/utils/masterCode.js";

// Purane bookers ko MasterCode do (sirf jahan abhi nahi hai).
// Jo codes pehle se maujood hain unhein nahi chherte.
// Ek vendor ke LastOrderBookerNo ko uske highest OrderBookerCode par set karo.

const pad = (n) => String(n).padStart(2, "0");

await connectDB();

const vendors = await Vendor.find({}, { code: 1 }).lean();
let vendorsUpdated = 0;
let bookersBackfilled = 0;

for (const vendor of vendors) {
  const vendorCode = vendor.code;
  const bookers = await OrderBooker.find({ Vendor: vendor._id })
    .sort({ createdAt: 1, _id: 1 })
    .select("OrderBookerCode MasterCode VendorCode")
    .lean();

  const missing = bookers.filter((b) => !b.MasterCode);
  const alreadyCoded = bookers.filter((b) => b.MasterCode);

  let lastNo = 0;
  for (const b of alreadyCoded) {
    const n = Number(String(b.OrderBookerCode ?? "").replace(/\D/g, "")) || 0;
    if (n > lastNo) lastNo = n;
  }

  for (const b of missing) {
    lastNo += 1;
    const OrderBookerCode = pad(lastNo);
    await OrderBooker.updateOne(
      { _id: b._id },
      {
        $set: {
          VendorCode: vendorCode,
          OrderBookerCode,
          MasterCode: buildMasterCode(vendorCode, OrderBookerCode),
        },
      },
    );
    bookersBackfilled += 1;
  }

  if (missing.length === 0 && alreadyCoded.length) {
    lastNo = alreadyCoded.reduce((max, b) => {
      const n = Number(String(b.OrderBookerCode ?? "").replace(/\D/g, "")) || 0;
      return n > max ? n : max;
    }, 0);
  }

  await Vendor.updateOne(
    { _id: vendor._id },
    { $set: { LastOrderBookerNo: lastNo } },
  );
  vendorsUpdated += 1;
}

const skippedNoVendor = await OrderBooker.countDocuments({
  Vendor: { $exists: false },
});

console.log(
  `Vendors updated: ${vendorsUpdated}. Bookers backfilled: ${bookersBackfilled}. Skipped (no Vendor): ${skippedNoVendor}.`,
);

await mongoose.connection.close();
process.exit(0);
