import mongoose from "mongoose";

export default async function connectDB() {
  mongoose.set("strictQuery", true);
  mongoose.set("sanitizeFilter", true);
  await mongoose.connect(process.env.MONGO_URI, {
    autoIndex: !process.env.isProd,
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10000,
  });
  console.log("MongoDB connected");
}
