import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const doc = await db.collection("hremployees").findOne({});
console.log("keys", Object.keys(doc || {}));
console.log(JSON.stringify(doc, null, 2).slice(0, 2500));

const ebf = await db.collection("EmployeeEBFAccount").findOne({});
console.log("ebf account", JSON.stringify(ebf, null, 2));

const loan = await db.collection("EmployeeLoanAccount").findOne({});
console.log("loan account", JSON.stringify(loan, null, 2));

// chart account by ObjectId in account field
const accId = ebf?.account;
if (accId) {
  const coa = await db.collection("chartofaccounts").findOne({
    _id: new mongoose.Types.ObjectId(String(accId)),
  });
  console.log(
    "coa by account field",
    coa
      ? { id: String(coa._id), code: coa.AccountCode, name: coa.AccountName }
      : null,
  );
}

await mongoose.disconnect();
