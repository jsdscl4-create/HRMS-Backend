import mongoose from "mongoose";
import "dotenv/config";

const PERMS = ["SND Attendance", "Order Booker Attendance"];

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

console.log("admin", {
  id: String(admin._id),
  firstname: admin.firstname,
  email: admin.email,
  userType: admin.userType,
  selectRole: admin.selectRole,
});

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

console.log(
  "user has SND Attendance",
  refreshed.Roles?.includes("SND Attendance"),
);
console.log(
  "user has Order Booker Attendance",
  refreshed.Roles?.includes("Order Booker Attendance"),
);
console.log("roles count", merged.length);

await mongoose.disconnect();
