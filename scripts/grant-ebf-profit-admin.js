import mongoose from "mongoose";
import "dotenv/config";

const PERMS = ["List EBF Profit Distribute", "Divide EBF Profit"];

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const admin = await db.collection("users").findOne({
  $or: [
    { firstname: /^admin$/i },
    { email: "admin@js.com" },
  ],
});

if (!admin) {
  console.error("admin not found");
  await mongoose.disconnect();
  process.exit(1);
}

const userUpdate = await db.collection("users").updateOne(
  { _id: admin._id },
  { $addToSet: { Roles: { $each: PERMS } } },
);
console.log(
  "user.Roles → matched",
  userUpdate.matchedCount,
  "modified",
  userUpdate.modifiedCount,
);

const refreshed = await db.collection("users").findOne(
  { _id: admin._id },
  { projection: { Roles: 1 } },
);
const merged = [
  ...new Set([...(refreshed.Roles || []).map(String), ...PERMS]),
].filter((p) => p && !/^[a-fA-F0-9]{24}$/.test(p) && !p.startsWith("$"));

const roleUpdate = await db.collection("roles").updateOne(
  { userId: admin._id },
  {
    $set: {
      permissions: merged,
      updatedAt: new Date(),
    },
    $setOnInsert: {
      userId: admin._id,
      createdAt: new Date(),
    },
  },
  { upsert: true },
);
console.log(
  "roles doc → matched",
  roleUpdate.matchedCount,
  "modified",
  roleUpdate.modifiedCount,
  "upserted",
  Boolean(roleUpdate.upsertedId),
);

const role = await db.collection("roles").findOne({ userId: admin._id });
console.log("role perms count", role?.permissions?.length);
console.log(
  "ticked List EBF Profit Distribute",
  role?.permissions?.includes("List EBF Profit Distribute"),
);
console.log(
  "ticked Divide EBF Profit",
  role?.permissions?.includes("Divide EBF Profit"),
);
console.log(
  "user.Roles has both",
  refreshed.Roles?.includes("List EBF Profit Distribute"),
  refreshed.Roles?.includes("Divide EBF Profit"),
);

await mongoose.disconnect();
