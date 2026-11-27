import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const sharedId = "68f1dc25c7c8743dab737773";
const accounts = await db
  .collection("EmployeeEBFAccount")
  .aggregate([
    { $group: { _id: "$account", n: { $sum: 1 } } },
    { $sort: { n: -1 } },
    { $limit: 10 },
  ])
  .toArray();
console.log("EBF account field groups", accounts);

const refs = await db
  .collection("EmployeeEBFAccount")
  .aggregate([
    {
      $group: {
        _id: { $trim: { input: { $toString: "$AccountRef" } } },
        n: { $sum: 1 },
      },
    },
    { $sort: { n: -1 } },
    { $limit: 10 },
  ])
  .toArray();
console.log("AccountRef groups", refs);

// vouchers mentioning shared account
const vCount = await db.collection("vouchers").countDocuments({
  "VoucharData.Account": {
    $in: [sharedId, new mongoose.Types.ObjectId(sharedId)],
  },
});
console.log("vouchers with shared EBF account", vCount);

const opening = await db.collection("account-openings").findOne({});
const openingRows = Array.isArray(opening?.AccountsData)
  ? opening.AccountsData
  : [];
const ebfOpenRows = openingRows.filter((r) =>
  String(r.Account || "").includes(sharedId),
);
console.log("opening doc dates", opening?.DateStart, opening?.DateEnd);
console.log("opening rows for shared EBF", ebfOpenRows.length, ebfOpenRows.slice(0, 2));

// any COA whose name matches an employee EBF account name
const ebfAcc = await db.collection("EmployeeEBFAccount").findOne({});
const name = String(ebfAcc?.name || "").replace(/^EBF-\s*/i, "").trim();
const coaByName = await db.collection("chart-of-accounts").findOne({
  AccountName: new RegExp(name.split(/\s+/)[0] || "NOPE", "i"),
});
console.log("sample emp ebf name", ebfAcc?.name, "coa match", coaByName);

await mongoose.disconnect();
