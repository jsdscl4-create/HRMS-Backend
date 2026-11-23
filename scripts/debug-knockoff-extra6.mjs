import dotenv from "dotenv";
import { createRequire } from "module";
import { pathToFileURL } from "url";

dotenv.config();
const uri =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  process.env.DB_URI ||
  process.env.DATABASE_URL;

const require = createRequire("D:/JSERP-Original/backend/utils/invoiceKnockOff.js");
const legacyMongoose = require("mongoose");

await legacyMongoose.connect(uri);

const { getKnockoffPoolVouchers } = await import(
  pathToFileURL("D:/JSERP-Original/backend/utils/invoiceKnockOff.js").href
);
const DistrbutorModal = (
  await import(
    pathToFileURL("D:/JSERP-Original/backend/modal/DistributerModal.js").href
  )
).default;

const ourMongoose = (await import("mongoose")).default;
await ourMongoose.connect(uri);
const { loadKnockoffPoolLines } = await import(
  "../src/modules/reports/accountReports/clientAgingLedger/clientAgingLedger.knockoffPool.js"
);
const { Distributor } = await import(
  "../src/modules/setups/distributorSetups/distributor/distributor.model.js"
);

const distributors = await Distributor.collection
  .find({}, { projection: { DistrbutorName: 1, DistrbutorSystemCode: 1, code: 1 } })
  .toArray();
const byId = new Map(
  distributors.map((d) => [
    String(d._id),
    {
      name: String(d.DistrbutorName || "").trim(),
      code: String(d.code || d.DistrbutorSystemCode || "").trim(),
    },
  ]),
);
const partyIds = distributors.map((d) => String(d._id));

const ourLines = await loadKnockoffPoolLines(partyIds);
const ourKept = ourLines.filter((l) => byId.get(l.clientId)?.name);
const ourKeys = new Set(
  ourKept.map(
    (l) =>
      `${l.voucherNumber}|${l.clientId}|${Number(l.openCredit).toFixed(2)}|${l.clientRef2}`,
  ),
);

const legacyVouchers = await getKnockoffPoolVouchers("", {
  distributorsOnly: true,
});

const legacyFlat = [];
for (const voucher of legacyVouchers) {
  for (const line of voucher.VoucharData || []) {
    const clientId = String(line.Client || "").trim();
    const info = byId.get(clientId);
    const name = info?.name || "";
    const open = Number(
      (Number(line.Credit || 0) - Number(line.Remain || 0)).toFixed(2),
    );
    if (open <= 0 || !name) continue;
    legacyFlat.push({
      voucherNumber: String(voucher.VoucherNumber || ""),
      voucherDate: String(voucher.VoucherDate || "").slice(0, 10),
      voucherType: String(voucher.VoucherType || ""),
      clientId,
      clientCode: info?.code || "",
      clientName: name,
      openCredit: open,
      credit: Number(line.Credit || 0),
      remain: Number(line.Remain || 0),
      clientRef2: String(line.ClientRef2 ?? ""),
      narration: String(line.Narration || ""),
    });
  }
}

const onlyLegacy = legacyFlat.filter(
  (l) =>
    !ourKeys.has(
      `${l.voucherNumber}|${l.clientId}|${Number(l.openCredit).toFixed(2)}|${l.clientRef2}`,
    ),
);

const sum = (rows) =>
  Number(rows.reduce((a, r) => a + (Number(r.openCredit) || 0), 0).toFixed(2));

console.log(
  JSON.stringify(
    {
      our: { n: ourKept.length, credit: sum(ourKept) },
      legacy: { n: legacyFlat.length, credit: sum(legacyFlat) },
      extraInOldOnly: {
        n: onlyLegacy.length,
        credit: sum(onlyLegacy),
        rows: onlyLegacy,
      },
    },
    null,
    2,
  ),
);

await legacyMongoose.disconnect();
await ourMongoose.disconnect();
