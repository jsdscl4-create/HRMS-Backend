import mongoose from "mongoose";
import "dotenv/config";

const uri =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  "mongodb://localhost:27017/JafferSons";
const id = process.argv[2] || "685b98e0b6de055fd671245f";

await mongoose.connect(uri);
const db = mongoose.connection.db;
const oid = new mongoose.Types.ObjectId(id);

const cols = (await db.listCollections().toArray()).map((c) => c.name);
console.log(
  "product-like",
  cols.filter((n) => /sku|product/i.test(n)),
);

for (const name of cols.filter((n) => /sku|product/i.test(n))) {
  const byId = await db.collection(name).findOne({ _id: oid });
  if (byId) {
    console.log("FOUND in", name, {
      ProductName: byId.ProductName,
      code: byId.code,
      CodeRef: byId.CodeRef,
      salesFlowRef: byId.salesFlowRef,
      softDelete: byId.softDelete,
    });
  }
}

const tp = await db
  .collection("totalproducts")
  .find({
    $or: [{ Product: oid }, { ProductName: id }, { ProductName: oid }],
  })
  .toArray();
console.log("totalproducts for this id", tp.length);

// Compare with earlier known good product
const goodId = "685b98cdb6de055fd670f138";
const good = await db.collection("skus").findOne({
  _id: new mongoose.Types.ObjectId(goodId),
});
console.log("known-good sku", {
  id: goodId,
  ProductName: good?.ProductName,
  CodeRef: good?.CodeRef,
  salesFlowRef: good?.salesFlowRef,
});

const sample = await db
  .collection("skus")
  .find({})
  .project({ ProductName: 1, CodeRef: 1, salesFlowRef: 1 })
  .sort({ _id: -1 })
  .limit(5)
  .toArray();
console.log(
  "latest skus",
  sample.map((s) => ({
    id: String(s._id),
    name: s.ProductName,
    CodeRef: s.CodeRef,
  })),
);

await mongoose.disconnect();
