import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

for (const name of ["ebfbalances", "ebftransactions", "ebf-openings", "EBF-Opening"]) {
  const n = await db.collection(name).countDocuments();
  const s = await db.collection(name).find({}).limit(2).toArray();
  console.log("====", name, n);
  console.log(JSON.stringify(s, null, 2).slice(0, 800));
}

const ebfLike = await db
  .collection("chart-of-accounts")
  .find({ AccountName: /EBF/i })
  .project({ AccountCode: 1, AccountName: 1, Stage: 1 })
  .limit(20)
  .toArray();
console.log("EBF COA sample", ebfLike);

const byRef = await db.collection("chart-of-accounts").findOne({
  AccountCode: "20506001370",
});
console.log("by AccountRef code", byRef);

const desig = await db.collection("designations").findOne({});
const desig2 = await db.collection("hrdesignations").findOne({}).catch(() => null);
console.log(
  "designation cols sample",
  desig && Object.keys(desig),
  desig2 && Object.keys(desig2),
);

await mongoose.disconnect();
