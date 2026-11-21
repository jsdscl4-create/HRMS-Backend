/**
 * Reproduce old UI row math against live getKnockoffPoolVouchers + DistrbutorNameId shape.
 * Focus: which lines have a resolvable distributor name.
 */
import dotenv from "dotenv";
import { createRequire } from "module";
import { pathToFileURL } from "url";

dotenv.config();
const uri =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  process.env.DB_URI ||
  process.env.DATABASE_URL;

const require = createRequire(
  "D:/JSERP-Original/backend/utils/invoiceKnockOff.js",
);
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

const vouchers = await getKnockoffPoolVouchers("", { distributorsOnly: true });
const distributors = await DistrbutorModal.find(
  {},
  { DistrbutorName: 1, code: 1, DistrbutorSystemCode: 1 },
).lean();

// Simulate HTTP JSON (string ids) like the browser
const customers = JSON.parse(JSON.stringify(distributors));
const voucherJson = JSON.parse(JSON.stringify(vouchers));

const byIdStrict = new Map(customers.map((c) => [c._id, c]));
const byIdLoose = new Map(
  customers.map((c) => [String(c._id), c]),
);

const flatten = (matchFn) => {
  const rows = [];
  for (const item of voucherJson) {
    for (const vd of item.VoucharData || []) {
      const clientInfo = matchFn(vd.Client);
      const credit = Number(
        (Number(vd.Credit || 0) - Number(vd.Remain || 0)).toFixed(2),
      );
      rows.push({
        voucherNumber: item.VoucherNumber,
        credit,
        client: clientInfo?.DistrbutorName || "",
        clientCode: clientInfo?.code || clientInfo?.DistrbutorSystemCode || "",
        clientRef2: vd.ClientRef2,
        clientId: vd.Client,
        clientIdType: typeof vd.Client,
      });
    }
  }
  return rows
    .filter((item) => item.credit > 0)
    .filter((item) => item.client !== "");
};

// Old UI exact: client._id === vd.Client (after JSON both strings usually)
const oldExact = flatten((clientId) =>
  customers.find((client) => client._id === clientId),
);

// Loose String() match
const loose = flatten((clientId) => byIdLoose.get(String(clientId)));

// Count all credit>0 before name filter
let allOpen = 0;
let allOpenCredit = 0;
const unnamed = [];
for (const item of voucherJson) {
  for (const vd of item.VoucharData || []) {
    const credit = Number(
      (Number(vd.Credit || 0) - Number(vd.Remain || 0)).toFixed(2),
    );
    if (credit <= 0) continue;
    allOpen += 1;
    allOpenCredit += credit;
    const found = byIdLoose.get(String(vd.Client));
    if (!found?.DistrbutorName) {
      unnamed.push({
        voucherNumber: item.VoucherNumber,
        clientId: vd.Client,
        credit,
        clientRef2: vd.ClientRef2,
      });
    }
  }
}

const sum = (rows) =>
  Number(rows.reduce((a, r) => a + (Number(r.credit) || 0), 0).toFixed(2));

console.log(
  JSON.stringify(
    {
      vouchers: voucherJson.length,
      allOpenLines: { n: allOpen, credit: Number(allOpenCredit.toFixed(2)) },
      oldExactMatch: { n: oldExact.length, credit: sum(oldExact) },
      looseMatch: { n: loose.length, credit: sum(loose) },
      unnamedSample: unnamed.slice(0, 10),
      unnamedCount: unnamed.length,
      sampleClientIdTypes: [
        ...new Set(
          voucherJson
            .flatMap((v) => (v.VoucharData || []).map((l) => typeof l.Client))
            .slice(0, 20),
        ),
      ],
      sampleIds: voucherJson[0]
        ? {
            client: voucherJson[0].VoucharData?.[0]?.Client,
            customer0: customers[0]?._id,
            eq:
              customers[0]?._id ===
              voucherJson[0].VoucharData?.[0]?.Client,
          }
        : null,
      targetOldUi: { n: 384, credit: 20302765.88 },
    },
    null,
    2,
  ),
);

await legacyMongoose.disconnect();
