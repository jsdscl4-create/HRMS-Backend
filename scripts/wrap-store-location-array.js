/**
 * Safe one-time migration: wrap scalar Store.Location → [Location].
 * Does not change stores that already have Location as an array.
 * Stock / TotalProduct / transactions are not touched.
 *
 * Usage: node scripts/wrap-store-location-array.js
 */
import "dotenv/config";
import mongoose from "mongoose";

await mongoose.connect(process.env.MONGO_URI);

const stores = mongoose.connection.db.collection("stores");

const result = await stores.updateMany(
  {
    Location: { $exists: true, $ne: null, $not: { $type: "array" } },
  },
  [
    {
      $set: {
        Location: ["$Location"],
      },
    },
  ],
);

console.log(
  "wrap-store-location-array:",
  "matched",
  result.matchedCount,
  "modified",
  result.modifiedCount,
);

await mongoose.disconnect();
