/**
 * Backfill Location (Site location id) on opening lines from store.
 * - Account openings AccountsData
 * - Client openings ClientData
 * - Vendor openings VendorData
 * - Opening inventory InvoetoryData (only where Location missing)
 *
 * Rules:
 * - Line with store → Store.Location primary (Site id for that store)
 * - Blank / "0" / Head Office store → Site location id
 *
 * Usage: node scripts/backfill-opening-locations.js
 */
import "dotenv/config";
import mongoose from "mongoose";

const SITE_NAME = "Site";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const locations = db.collection("locations");
const stores = db.collection("stores");
const accountOpenings = db.collection("account-openings");
const clientOpenings = db.collection("client-openings");
const vendorOpenings = db.collection("vendor-openings");
const openingInventories = db.collection("opening-inventories");

const site = await locations.findOne({
  LocationName: { $regex: `^${SITE_NAME}$`, $options: "i" },
  softDelete: { $ne: true },
});
const siteId = site?._id ? String(site._id) : "";
if (!siteId) {
  console.error("Site location not found — aborting.");
  await mongoose.disconnect();
  process.exit(1);
}

const storeDocs = await stores
  .find({ softDelete: { $ne: true } })
  .project({ Location: 1 })
  .toArray();

const locByStore = new Map();
for (const store of storeDocs) {
  const raw = store.Location;
  let id = "";
  if (Array.isArray(raw) && raw.length) id = String(raw[0]?._id ?? raw[0] ?? "");
  else if (raw != null && raw !== "") id = String(raw._id ?? raw);
  if (id) locByStore.set(String(store._id), id);
}

const locationForStore = (storeValue) => {
  const sid = String(storeValue?._id ?? storeValue ?? "").trim();
  if (!sid || sid === "0" || sid === "null" || sid === "undefined") {
    return siteId;
  }
  return locByStore.get(sid) || siteId;
};

const oid = (hex) => {
  try {
    return new mongoose.Types.ObjectId(String(hex));
  } catch {
    return null;
  }
};

const patchAccountDoc = (doc) => {
  const rows = Array.isArray(doc.AccountsData) ? doc.AccountsData : [];
  let changed = 0;
  const next = rows.map((row) => {
    const existing = row.Location || row.location;
    if (existing) return row;
    const loc = locationForStore(row.store ?? row.Store);
    const locationOid = oid(loc);
    if (!locationOid) return row;
    changed += 1;
    return { ...row, Location: locationOid };
  });
  return { next, changed };
};

const patchClientDoc = (doc) => {
  const rows = Array.isArray(doc.ClientData) ? doc.ClientData : [];
  let changed = 0;
  const next = rows.map((row) => {
    if (row.Location) return row;
    const loc = locationForStore(row.store ?? row.Store);
    const locationOid = oid(loc);
    if (!locationOid) return row;
    changed += 1;
    return { ...row, Location: locationOid };
  });
  return { next, changed };
};

const patchVendorDoc = (doc) => {
  const rows = Array.isArray(doc.VendorData) ? doc.VendorData : [];
  let changed = 0;
  const next = rows.map((row) => {
    if (row.Location) return row;
    const loc = locationForStore(row.Store ?? row.store);
    const locationOid = oid(loc);
    if (!locationOid) return row;
    changed += 1;
    return { ...row, Location: locationOid };
  });
  return { next, changed };
};

const patchInventoryDoc = (doc) => {
  const rows = Array.isArray(doc.InvoetoryData) ? doc.InvoetoryData : [];
  let changed = 0;
  const next = rows.map((row) => {
    if (row.Location) return row;
    const loc = locationForStore(row.Store ?? row.store);
    const locationOid = oid(loc);
    if (!locationOid) return row;
    changed += 1;
    return { ...row, Location: locationOid };
  });
  return { next, changed };
};

const runCollection = async (collection, field, patchFn) => {
  const docs = await collection.find({ softDelete: { $ne: true } }).toArray();
  let docsTouched = 0;
  let linesTouched = 0;
  for (const doc of docs) {
    const { next, changed } = patchFn(doc);
    if (!changed) continue;
    await collection.updateOne({ _id: doc._id }, { $set: { [field]: next } });
    docsTouched += 1;
    linesTouched += changed;
  }
  return { docsTouched, linesTouched, total: docs.length };
};

const a = await runCollection(accountOpenings, "AccountsData", patchAccountDoc);
const c = await runCollection(clientOpenings, "ClientData", patchClientDoc);
const v = await runCollection(vendorOpenings, "VendorData", patchVendorDoc);
const i = await runCollection(
  openingInventories,
  "InvoetoryData",
  patchInventoryDoc,
);

console.log("backfill-opening-locations Site=", siteId);
console.log("account-openings", a);
console.log("client-openings", c);
console.log("vendor-openings", v);
console.log("opening-inventories", i);

await mongoose.disconnect();
