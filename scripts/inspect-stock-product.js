import mongoose from "mongoose";
import "dotenv/config";

const uri =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  "mongodb://localhost:27017/JafferSons";
const id = process.argv[2] || "685b98cdb6de055fd670f138";

await mongoose.connect(uri);
const cols = await mongoose.connection.db.listCollections().toArray();
const tp = cols.find((c) => /totalproduct/i.test(c.name));
console.log("collection", tp?.name || "totalproducts");
const oid = new mongoose.Types.ObjectId(id);
const rows = await mongoose.connection.db
  .collection(tp?.name || "totalproducts")
  .find({
    $or: [
      { Product: id },
      { ProductName: id },
      { Product: oid },
      { ProductName: oid },
    ],
  })
  .limit(20)
  .toArray();
console.log("found", rows.length);
for (const r of rows) {
  console.log({
    _id: String(r._id),
    Product: r.Product,
    ProductType: r.Product?.constructor?.name || typeof r.Product,
    ProductName: r.ProductName,
    ProductNameType: r.ProductName?.constructor?.name || typeof r.ProductName,
    Store: r.Store,
    StoreType: r.Store?.constructor?.name || typeof r.Store,
    Location: r.Location,
    LocationType: r.Location?.constructor?.name || typeof r.Location,
    TotalQuantity: r.TotalQuantity,
  });
}
await mongoose.disconnect();
