/**
 * Call legacy getKnockoffPoolVouchers against the same DB if the path is available,
 * OR reimplement keep with strictLeftover logic and compare.
 */
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import { pathToFileURL } from "url";

dotenv.config();
await mongoose.connect(
  process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.DB_URI ||
    process.env.DATABASE_URL,
);

// Try importing legacy util from JSERP-Original
let legacyPool = null;
try {
  const legacyUrl = pathToFileURL(
    "D:/JSERP-Original/backend/utils/invoiceKnockOff.js",
  ).href;
  const mod = await import(legacyUrl);
  legacyPool = mod.getKnockoffPoolVouchers;
} catch (error) {
  console.error("legacy import failed", error.message);
}

const { Distributor } = await import(
  "../src/modules/setups/distributorSetups/distributor/distributor.model.js"
);
const { loadKnockoffPoolLines } = await import(
  "../src/modules/reports/accountReports/clientAgingLedger/clientAgingLedger.knockoffPool.js"
);

const distributors = await Distributor.collection
  .find({}, { projection: { DistrbutorName: 1, DistrbutorSystemCode: 1 } })
  .toArray();
const byId = new Map(
  distributors.map((d) => [
    String(d._id),
    String(d.DistrbutorName || "").trim(),
  ]),
);
const partyIds = distributors.map((d) => String(d._id));

const ourLines = await loadKnockoffPoolLines(partyIds);
const ourKept = ourLines.filter((l) => byId.get(l.clientId));
const ourKeys = new Set(
  ourKept.map(
    (l) => `${l.voucherNumber}|${l.clientId}|${l.openCredit}|${l.clientRef2}`,
  ),
);

let legacyFlat = [];
if (legacyPool) {
  const vouchers = await legacyPool("", { distributorsOnly: true });
  for (const v of vouchers) {
    for (const line of v.VoucharData || []) {
      const clientId = String(line.Client || "");
      const name = byId.get(clientId) || "";
      const open = Number(
        (Number(line.Credit || 0) - Number(line.Remain || 0)).toFixed(2),
      );
      if (open <= 0 || !name) continue;
      legacyFlat.push({
        voucherNumber: String(v.VoucherNumber || ""),
        clientId,
        clientName: name,
        openCredit: open,
        clientRef2: String(line.ClientRef2 || ""),
        credit: Number(line.Credit || 0),
        remain: Number(line.Remain || 0),
      });
    }
  }
}

const legacyKeys = new Set(
  legacyFlat.map(
    (l) => `${l.voucherNumber}|${l.clientId}|${l.openCredit}|${l.clientRef2}`,
  ),
);

const onlyLegacy = legacyFlat.filter(
  (l) =>
    !ourKeys.has(
      `${l.voucherNumber}|${l.clientId}|${l.openCredit}|${l.clientRef2}`,
    ),
);
const onlyOurs = ourKept.filter(
  (l) =>
    !legacyKeys.has(
      `${l.voucherNumber}|${l.clientId}|${l.openCredit}|${l.clientRef2}`,
    ),
);

const sum = (rows) =>
  Number(rows.reduce((a, r) => a + (Number(r.openCredit) || 0), 0).toFixed(2));

console.log(
  JSON.stringify(
    {
      our: { n: ourKept.length, credit: sum(ourKept) },
      legacy: { n: legacyFlat.length, credit: sum(legacyFlat) },
      onlyLegacy: {
        n: onlyLegacy.length,
        credit: sum(onlyLegacy),
        rows: onlyLegacy,
      },
      onlyOurs: {
        n: onlyOurs.length,
        credit: sum(onlyOurs),
        rows: onlyOurs.slice(0, 10),
      },
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
