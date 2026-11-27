import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const opening = await db.collection("account-openings").findOne({});
const rows = Array.isArray(opening?.AccountsData) ? opening.AccountsData : [];
console.log("opening rows", rows.length);
console.log("sample", JSON.stringify(rows.slice(0, 3), null, 2));

const ref = "20506001370";
const hit = rows.filter(
  (r) =>
    String(r.Account || "").includes(ref) ||
    String(r.AccountCode || "") === ref ||
    String(r.code || "") === ref,
);
console.log("hit by ref", hit.length, hit[0]);

// voucher line sample with Account type
const v = await db.collection("vouchers").findOne({
  "VoucharData.Account": { $exists: true },
});
console.log(
  "voucher line Account sample",
  v?.VoucharData?.[0]?.Account,
  typeof v?.VoucharData?.[0]?.Account,
);

await mongoose.disconnect();
