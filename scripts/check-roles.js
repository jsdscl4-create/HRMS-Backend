import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const collections = await db.listCollections().toArray();
console.log(
  "collections with role:",
  collections.map((c) => c.name).filter((n) => /role|user/i.test(n)),
);

for (const name of ["roles", "role", "Roles"]) {
  try {
    const count = await db.collection(name).countDocuments();
    console.log(name, "count", count);
    const sample = await db.collection(name).find({}).limit(2).toArray();
    console.log(name, "sample keys", sample.map((d) => Object.keys(d)));
    console.log(JSON.stringify(sample, null, 2).slice(0, 1500));
  } catch (e) {
    console.log(name, e.message);
  }
}

const admin = await db.collection("users").findOne({ firstname: "admin" });
console.log("admin id", String(admin._id));

const byUserId = await db.collection("roles").find({
  $or: [
    { userId: admin._id },
    { userId: String(admin._id) },
    { UserId: admin._id },
  ],
}).toArray();
console.log("roles for admin", byUserId.length, byUserId[0]?.permissions?.slice?.(0, 10));

const anyWithDelete = await db
  .collection("roles")
  .find({ permissions: "Delete User Role" })
  .limit(5)
  .toArray();
console.log(
  "roles with Delete User Role",
  anyWithDelete.map((r) => ({ userId: r.userId, n: r.permissions?.length })),
);

const anyWithList = await db
  .collection("roles")
  .find({ permissions: "List User Role" })
  .limit(5)
  .toArray();
console.log(
  "roles with List User Role",
  anyWithList.map((r) => ({ userId: String(r.userId), n: r.permissions?.length })),
);

await mongoose.disconnect();
