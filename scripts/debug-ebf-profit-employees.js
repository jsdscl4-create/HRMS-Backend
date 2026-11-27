import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const cols = (await db.listCollections().toArray())
  .map((c) => c.name)
  .filter((n) => /emp|ebf|loan|Employee|EBF/i.test(n));
console.log("cols", cols);

for (const name of cols) {
  console.log(name, await db.collection(name).countDocuments());
}

const empNames = cols.filter((n) => /employee/i.test(n) && !/account|ebf|loan|bad/i.test(n));
console.log("emp candidates", empNames);

for (const empCol of empNames.length ? empNames : ["employees"]) {
  const total = await db.collection(empCol).countDocuments();
  const hasEbf = await db.collection(empCol).countDocuments({
    "otherInfo.hasEBF": true,
  });
  const hasEbfTrue = await db.collection(empCol).countDocuments({
    "otherInfo.hasEBF": { $in: [true, "true", 1, "1"] },
  });
  const sample = await db
    .collection(empCol)
    .find({})
    .project({
      employeeCode: 1,
      "personalInfo.fullName": 1,
      otherInfo: 1,
      isActive: 1,
    })
    .limit(8)
    .toArray();
  console.log({ empCol, total, hasEbf, hasEbfTrue, sample });
}

for (const name of [
  "EmployeeEBFAccount",
  "employeeebfaccounts",
  "EBFAccount",
  "ebfaccounts",
  "EBF-Opening",
]) {
  try {
    const n = await db.collection(name).countDocuments();
    const s = await db.collection(name).find({}).limit(2).toArray();
    console.log(name, n, JSON.stringify(s).slice(0, 400));
  } catch (e) {
    console.log(name, e.message);
  }
}

await mongoose.disconnect();
