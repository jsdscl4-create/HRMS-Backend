import "dotenv/config";
import "../config/bootstrap.js";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { startSmsWorker } from "./sms.worker.js";

await connectDB();

const smsWorker = startSmsWorker();

console.log("SMS worker process started");

const shutdown = async () => {
  console.log("SMS worker shutting down…");
  setTimeout(() => process.exit(1), 10000).unref();
  try {
    await smsWorker.close();
  } catch (err) {
    console.error("Error closing SMS worker:", err?.message || err);
  }
  try {
    await mongoose.connection.close(false);
  } catch (err) {
    console.error("Error closing MongoDB:", err?.message || err);
  }
  process.exit(0);
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
