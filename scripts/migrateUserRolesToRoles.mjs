import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

const apply = process.argv.includes("--apply");
const dryRun = !apply;

const text = (value) => String(value ?? "").trim();

const uniquePermissions = (values) => {
  const seen = new Set();
  const out = [];
  for (const value of Array.isArray(values) ? values : []) {
    if (value == null || typeof value === "object") continue;
    const label = text(value);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out;
};

const samePermissions = (left, right) => {
  if (left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
};

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;
const usersCol = db.collection("users");
const rolesCol = db.collection("roles");

const users = await usersCol
  .find({})
  .project({ firstname: 1, Roles: 1, selectRole: 1, isBoss: 1, userType: 1 })
  .toArray();
const roleDocs = await rolesCol.find({}).toArray();

const rolesByUserId = new Map();
const orphanRoles = [];
for (const doc of roleDocs) {
  const userId = text(doc.userId);
  if (!userId) {
    orphanRoles.push(doc);
    continue;
  }
  if (!rolesByUserId.has(userId)) rolesByUserId.set(userId, []);
  rolesByUserId.get(userId).push(doc);
}

const planned = [];
for (const user of users) {
  const userId = String(user._id);
  const existing = rolesByUserId.get(userId) || [];
  const keep = existing[0] || null;
  const fromUser = uniquePermissions(user.Roles);
  const fromRole = uniquePermissions(keep?.permissions);
  const permissions = fromUser.length ? fromUser : fromRole;
  const source = fromUser.length
    ? "users.Roles"
    : fromRole.length
      ? "existing roles.permissions"
      : "empty";

  let action = "insert";
  if (keep && samePermissions(uniquePermissions(keep.permissions), permissions) && existing.length === 1) {
    action = "unchanged";
  } else if (keep) {
    action = "update";
  }

  planned.push({
    firstname: user.firstname,
    userId,
    source,
    permissionCount: permissions.length,
    existingRoleDocs: existing.length,
    action,
    isBoss: user.isBoss === true || text(user.isBoss).toLowerCase() === "true",
    permissions,
    keepId: keep ? String(keep._id) : null,
    extraRoleIds: existing.slice(1).map((doc) => String(doc._id)),
  });
}

const summary = {
  mode: dryRun ? "dry-run" : "apply",
  users: users.length,
  rolesBefore: roleDocs.length,
  rolesWithUserId: roleDocs.length - orphanRoles.length,
  orphanRolesWithoutUserId: orphanRoles.length,
  insert: planned.filter((row) => row.action === "insert").length,
  update: planned.filter((row) => row.action === "update").length,
  unchanged: planned.filter((row) => row.action === "unchanged").length,
  emptyPermissions: planned.filter((row) => row.permissionCount === 0).length,
  saeed: planned.find((row) => text(row.firstname).toLowerCase() === "saeed") || null,
};

console.log(
  JSON.stringify(
    {
      summary: {
        ...summary,
        saeed: summary.saeed
          ? {
              firstname: summary.saeed.firstname,
              userId: summary.saeed.userId,
              source: summary.saeed.source,
              permissionCount: summary.saeed.permissionCount,
              action: summary.saeed.action,
            }
          : null,
      },
      users: planned.map((row) => ({
        firstname: row.firstname,
        userId: row.userId,
        source: row.source,
        permissionCount: row.permissionCount,
        action: row.action,
        isBoss: row.isBoss,
      })),
    },
    null,
    2,
  ),
);

if (dryRun) {
  await mongoose.disconnect();
  process.exit(0);
}

const now = new Date();
for (const row of planned) {
  const userId = new mongoose.Types.ObjectId(row.userId);
  if (row.keepId) {
    await rolesCol.updateOne(
      { _id: new mongoose.Types.ObjectId(row.keepId) },
      {
        $set: {
          userId,
          permissions: row.permissions,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
    );
  } else {
    await rolesCol.insertOne({
      userId,
      permissions: row.permissions,
      createdBy: userId,
      updatedBy: userId,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (row.extraRoleIds.length) {
    await rolesCol.deleteMany({
      _id: { $in: row.extraRoleIds.map((id) => new mongoose.Types.ObjectId(id)) },
    });
  }
}

if (orphanRoles.length) {
  await rolesCol.deleteMany({
    $or: [{ userId: { $exists: false } }, { userId: null }, { userId: "" }],
  });
}

try {
  await rolesCol.createIndex({ userId: 1 }, { unique: true, name: "userId_unique" });
} catch (error) {
  console.error("unique userId index failed", error?.message || error);
}

const afterRoles = await rolesCol.countDocuments();
const afterWithUserId = await rolesCol.countDocuments({
  userId: { $exists: true, $ne: null },
});
const missing = [];
for (const user of users) {
  const found = await rolesCol.findOne({ userId: user._id });
  if (!found) missing.push(String(user._id));
}

console.log(
  JSON.stringify(
    {
      applied: true,
      rolesAfter: afterRoles,
      rolesWithUserIdAfter: afterWithUserId,
      usersMissingRoleDoc: missing,
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
