import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;
const groups = await db
  .collection("EmployeeLoanAccount")
  .aggregate([{ $group: { _id: "$account", n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 5 }])
  .toArray();
console.log(groups);
const sample = await db.collection("EmployeeLoanAccount").find({}).limit(3).toArray();
for (const s of sample) {
  const coa = await db.collection("chart-of-accounts").findOne({
    _id: new mongoose.Types.ObjectId(String(s.account)),
  });
  console.log(s.name, String(s.account), coa?.AccountCode, coa?.AccountName);
}
await mongoose.disconnect();
