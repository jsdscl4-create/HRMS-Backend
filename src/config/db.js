import mongoose from "mongoose";
import {
  applySafeObjectIdCast,
  applyTrustedQueryOperators,
} from "../utils/objectId.js";

const replicaTxnTypes = new Set([
  "ReplicaSetWithPrimary",
  "ReplicaSetNoPrimary",
  "Sharded",
  "LoadBalanced",
]);

const mongoSupportsTransactions = () => {
  const type = mongoose.connection.client?.topology?.description?.type;
  return replicaTxnTypes.has(type);
};

// Standalone Mongo (local) transactions allow nahi karta.
// withTransaction ko no-op banao taake saari services bina replica set ke chalain.
const skipTransactionsOnStandalone = () => {
  if (mongoSupportsTransactions()) return;
  const Session = mongoose.mongo?.ClientSession;
  if (!Session?.prototype?.withTransaction) return;

  Session.prototype.withTransaction = async function standaloneWithTransaction(
    fn,
  ) {
    return fn(this);
  };
  console.log("MongoDB standalone: transactions skipped");
};

export default async function connectDB() {
  applySafeObjectIdCast();
  applyTrustedQueryOperators();
  mongoose.set("strictQuery", true);
  mongoose.set("sanitizeFilter", true);
  await mongoose.connect(process.env.MONGO_URI, {
    autoIndex: !process.env.isProd,
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10000,
  });
  skipTransactionsOnStandalone();
  console.log("MongoDB connected");
}
