import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const result = await mongoose.connection.db.collection("users").updateOne(
  { firstname: "admin" },
  { $set: { userType: "Super Admin User" } },
);
console.log("matched", result.matchedCount, "modified", result.modifiedCount);
const admin = await mongoose.connection.db
  .collection("users")
  .findOne(
    { firstname: "admin" },
    { projection: { firstname: 1, lastname: 1, userType: 1, email: 1 } },
  );
console.log("admin now:", admin);
await mongoose.disconnect();
