import mongoose from "mongoose";
import { applySafeObjectIdCast } from "../utils/objectId.js";

export default async function connectDB() {
  applySafeObjectIdCast();
  mongoose.set("strictQuery", true);
  mongoose.set("sanitizeFilter", true);
  await mongoose.connect(process.env.MONGO_URI, {
    autoIndex: !process.env.isProd,
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10000,
  });
  console.log("MongoDB connected");
}
