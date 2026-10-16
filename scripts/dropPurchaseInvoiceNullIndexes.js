import "dotenv/config";
import mongoose from "mongoose";

// Purana unique index VoucherRef_1 null ko bhi unique samajhta hai.
// Is script se woh index drop hota hai; server restart ke baad naya partial index banega.

await mongoose.connect(process.env.MONGO_URI);
const col = mongoose.connection.collection("purchaseinvoices");

console.log("Indexes before:");
console.log(await col.indexes());

for (const name of ["VoucherRef_1", "RCNumber_1"]) {
  try {
    await col.dropIndex(name);
    console.log(`Dropped: ${name}`);
  } catch (error) {
    console.log(`Skip ${name}: ${error.codeName || error.message}`);
  }
}

console.log("Indexes after:");
console.log(await col.indexes());

await mongoose.disconnect();
process.exit(0);
