import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const col = mongoose.connection.db.collection("users");

const types = await col
  .aggregate([{ $group: { _id: "$userType", count: { $sum: 1 } } }, { $sort: { count: -1 } }])
  .toArray();
console.log("userType counts:", JSON.stringify(types, null, 2));

const superAdmins = await col
  .find(
    {
      $or: [
        { userType: "Super Admin User" },
        { userType: /super\s*admin/i },
        { selectRole: /super\s*admin/i },
      ],
      softDelete: { $ne: true },
    },
    {
      projection: {
        firstname: 1,
        lastname: 1,
        email: 1,
        userType: 1,
        selectRole: 1,
        permissionsAssigned: 1,
      },
    },
  )
  .toArray();
console.log("superAdmin matches:", JSON.stringify(superAdmins, null, 2));

const adminNamed = await col
  .find(
    { firstname: /admin/i },
    {
      projection: {
        firstname: 1,
        lastname: 1,
        email: 1,
        userType: 1,
        selectRole: 1,
        permissionsAssigned: 1,
      },
    },
  )
  .toArray();
console.log("firstname~admin:", JSON.stringify(adminNamed, null, 2));

const roleForAdmin = adminNamed[0]
  ? await mongoose.connection.db.collection("roles").findOne(
      { userId: adminNamed[0]._id },
      { projection: { permissions: 1 } },
    )
  : null;
if (roleForAdmin) {
  console.log(
    "admin role perm count:",
    roleForAdmin.permissions?.length,
    "has Delete User Role:",
    roleForAdmin.permissions?.includes("Delete User Role"),
  );
}

await mongoose.disconnect();
