import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.resolve("backups", `roles-migration-${stamp}`);
fs.mkdirSync(outDir, { recursive: true });

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const dump = async (name) => {
  const docs = await db.collection(name).find({}).toArray();
  const file = path.join(outDir, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(docs));
  return { collection: name, count: docs.length, file };
};

const users = await dump("users");
const roles = await dump("roles");

const summary = {
  createdAt: new Date().toISOString(),
  outDir,
  users,
  roles,
};
fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));

await mongoose.disconnect();
