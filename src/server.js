import "dotenv/config";
import "./config/bootstrap.js";
import mongoose from "mongoose";
import app from "./app.js";
import connectDB from "./config/db.js";
import dns from "node:dns";

dns.setServers(["8.8.8.8", "1.1.1.1"]);
await connectDB();
const server = app.listen(process.env.PORT, () =>
  console.log(`API running on :${process.env.PORT}`),
);
const shutdown = () => {
  server.close(() =>
    mongoose.connection.close(false).then(() => process.exit(0)),
  );
  setTimeout(() => process.exit(1), 10000).unref();
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
