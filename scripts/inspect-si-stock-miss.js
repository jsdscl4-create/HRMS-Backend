import mongoose from "mongoose";
import "dotenv/config";

const uri =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  "mongodb://localhost:27017/JafferSons";

const productId = process.argv[2] || "685b98e0b6de055fd671245f";
const storeId = process.argv[3] || "69589f74bed54ca7db54930c";
const locationId = process.argv[4] || "6b12523e57a53e769d91a7c4";

await mongoose.connect(uri);
const db = mongoose.connection.db;
const oid = new mongoose.Types.ObjectId(productId);

const sku = await db.collection("skus").findOne(
  { _id: oid },
  {
    projection: {
      ProductName: 1,
      code: 1,
      CodeRef: 1,
      salesFlowRef: 1,
      mastercode: 1,
    },
  },
);

const store = await db.collection("stores").findOne({
  _id: new mongoose.Types.ObjectId(storeId),
});
const badLoc = await db.collection("locations").findOne({
  _id: new mongoose.Types.ObjectId(locationId),
});

const rows = await db
  .collection("totalproducts")
  .find({
    $or: [
      { Product: oid },
      { ProductName: productId },
      { Product: productId },
    ],
  })
  .toArray();

console.log(
  JSON.stringify(
    {
      product: {
        name: sku?.ProductName,
        code: sku?.code,
        CodeRef: sku?.CodeRef,
        salesFlowRef: sku?.salesFlowRef,
        mastercode: sku?.mastercode,
      },
      invoiceTried: {
        store: store?.StoreName,
        storeCode: store?.code,
        storeLocations: store?.Location,
        location: badLoc?.LocationName,
        locationCode: badLoc?.code,
      },
      totalProductRows: rows.length,
      balances: await Promise.all(
        rows.map(async (r) => {
          const s = await db.collection("stores").findOne({ _id: r.Store });
          const l = await db.collection("locations").findOne({
            _id: r.Location,
          });
          return {
            TotalQuantity: r.TotalQuantity,
            Store: s?.StoreName,
            StoreCode: s?.code,
            StoreId: String(r.Store),
            Location: l?.LocationName,
            LocationCode: l?.code,
            LocationId: String(r.Location),
            matchInvoiceLoc: String(r.Location) === locationId,
          };
        }),
      ),
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
