import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const refs = await db
  .collection("EmployeeEBFAccount")
  .find({ AccountRef: { $nin: [null, "", " "] } })
  .project({ name: 1, AccountRef: 1, account: 1, empId: 1 })
  .limit(5)
  .toArray();
console.log("refs sample", refs);

for (const row of refs) {
  const code = String(row.AccountRef || "").trim();
  const coa = await db.collection("chart-of-accounts").findOne({
    $or: [{ AccountCode: code }, { CodeRef: code }, { masterCode: code }],
  });
  console.log(code, "→", coa && { id: String(coa._id), name: coa.AccountName, code: coa.AccountCode });
}

const voucherCols = (await db.listCollections().toArray())
  .map((c) => c.name)
  .filter((n) => /vouch/i.test(n));
console.log("voucher cols", voucherCols);

// AccountRef codes that look like COA - prefix 20506
const prefixCount = await db.collection("chart-of-accounts").countDocuments({
  AccountCode: /^20506/,
});
console.log("COA with 20506 prefix", prefixCount);
const prefixSample = await db
  .collection("chart-of-accounts")
  .find({ AccountCode: /^20506/ })
  .project({ AccountCode: 1, AccountName: 1 })
  .limit(10)
  .toArray();
console.log(prefixSample);

await mongoose.disconnect();
