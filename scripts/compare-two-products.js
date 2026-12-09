import mongoose from "mongoose";
import "dotenv/config";

const uri =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  "mongodb://localhost:27017/JafferSons";

await mongoose.connect(uri);
const db = mongoose.connection.db;
const ids = [
  "685b98e0b6de055fd671245f", // picked (no stock)
  "685b98cdb6de055fd670f138", // has stock
];

for (const id of ids) {
  const oid = new mongoose.Types.ObjectId(id);
  const p = await db.collection("products").findOne({ _id: oid });
  const tp = await db
    .collection("totalproducts")
    .find({
      $or: [{ Product: oid }, { ProductName: id }],
    })
    .toArray();
  const balances = [];
  for (const r of tp) {
    const s = await db.collection("stores").findOne({ _id: r.Store });
    const l = await db.collection("locations").findOne({ _id: r.Location });
    balances.push({
      qty: r.TotalQuantity,
      store: s?.StoreName,
      loc: l?.LocationName,
    });
  }
  console.log(
    JSON.stringify(
      {
        id,
        ProductName: p?.ProductName,
        code: p?.code,
        CodeRef: p?.CodeRef,
        salesFlowRef: p?.salesFlowRef,
        balances,
      },
      null,
      2,
    ),
  );
}

// Any other products with CodeRef ending SKU00001 or salesFlowRef SKU00001
const similar = await db
  .collection("products")
  .find({
    $or: [
      { CodeRef: /SKU00001/i },
      { salesFlowRef: /SKU00001/i },
      { CodeRef: "MKFSKU00001" },
    ],
  })
  .project({ ProductName: 1, CodeRef: 1, salesFlowRef: 1, code: 1 })
  .limit(20)
  .toArray();
console.log(
  "similar CodeRef/salesFlowRef",
  similar.map((s) => ({
    id: String(s._id),
    name: s.ProductName,
    CodeRef: s.CodeRef,
    salesFlowRef: s.salesFlowRef,
  })),
);

await mongoose.disconnect();
