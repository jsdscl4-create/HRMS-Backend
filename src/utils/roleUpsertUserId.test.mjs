import dotenv from "dotenv";
import mongoose from "mongoose";
import assert from "node:assert/strict";
import { applyDualIdMatch } from "./objectId.js";
import { Role } from "../modules/setups/userSetups/user/userRole.model.js";

dotenv.config();
applyDualIdMatch();
await mongoose.connect(process.env.MONGO_URI);

const userId = new mongoose.Types.ObjectId();
let savedId = null;
try {
  const saved = await Role.findOneAndUpdate(
    { userId },
    {
      $set: { userId, permissions: ["Dashboard"], updatedBy: userId },
      $setOnInsert: { createdBy: userId },
    },
    { upsert: true, returnDocument: "after" },
  ).lean();
  savedId = saved._id;
  assert.equal(String(saved.userId), String(userId));

  const again = await Role.findOneAndUpdate(
    { userId },
    {
      $set: { userId, permissions: ["Dashboard", "Costing"], updatedBy: userId },
      $setOnInsert: { createdBy: userId },
    },
    { upsert: true, returnDocument: "after" },
  ).lean();
  assert.equal(String(again._id), String(saved._id));
  assert.equal(String(again.userId), String(userId));

  const count = await Role.countDocuments({ userId });
  assert.equal(count, 1);
  console.log("roleUpsertUserId.test.mjs passed");
} finally {
  if (savedId) await Role.deleteOne({ _id: savedId });
  await mongoose.disconnect();
}
