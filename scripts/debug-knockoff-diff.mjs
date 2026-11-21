import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();
await mongoose.connect(
  process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.DB_URI ||
    process.env.DATABASE_URL,
);

const { loadKnockoffPoolLines } =
  await import(
    "../src/modules/reports/accountReports/clientAgingLedger/clientAgingLedger.knockoffPool.js"
  );
const { Distributor } = await import(
  "../src/modules/setups/distributorSetups/distributor/distributor.model.js"
);

const distributors = await Distributor.collection
  .find(
    { softDelete: mongoose.trusted({ $ne: true }) },
    { projection: { DistrbutorName: 1, DistrbutorSystemCode: 1, code: 1 } },
  )
  .toArray();

const allDistributors = await Distributor.collection
  .find({}, { projection: { DistrbutorName: 1, softDelete: 1, Status: 1 } })
  .toArray();

const partyIds = distributors.map((d) => String(d._id));
const byId = new Map(
  distributors.map((d) => [
    String(d._id),
    String(d.DistrbutorName || "").trim(),
  ]),
);

const lines = await loadKnockoffPoolLines(partyIds);
const withName = lines.filter((l) => byId.get(l.clientId));
const noName = lines.filter((l) => !byId.get(l.clientId));

const sum = (rows) =>
  rows.reduce((a, r) => a + (Number(r.openCredit) || 0), 0);

// Also try WITHOUT softDelete filter (legacy may include deleted distributors)
const allIds = allDistributors.map((d) => String(d._id));
const allById = new Map(
  allDistributors.map((d) => [
    String(d._id),
    {
      name: String(d.DistrbutorName || "").trim(),
      softDelete: d.softDelete,
      Status: d.Status,
    },
  ]),
);
const linesAll = await loadKnockoffPoolLines(allIds);
const withNameAll = linesAll.filter((l) => allById.get(l.clientId)?.name);
const softDeletedNamed = withNameAll.filter((l) => {
  const d = allById.get(l.clientId);
  return d?.softDelete === true;
});

const target = { total: 384, credit: 20302765.88 };
const our = { total: withName.length, credit: Number(sum(withName).toFixed(2)) };

console.log(
  JSON.stringify(
    {
      target,
      our,
      diff: {
        rows: target.total - our.total,
        credit: Number((target.credit - our.credit).toFixed(2)),
      },
      poolRaw: lines.length,
      droppedNoName: {
        n: noName.length,
        credit: Number(sum(noName).toFixed(2)),
        clients: [...new Set(noName.map((l) => l.clientId))].slice(0, 10),
      },
      includingSoftDeletedNamed: {
        n: withNameAll.length,
        credit: Number(sum(withNameAll).toFixed(2)),
        softDeletedNamedRows: softDeletedNamed.length,
        softDeletedCredit: Number(sum(softDeletedNamed).toFixed(2)),
      },
      distributorCounts: {
        active: distributors.length,
        all: allDistributors.length,
        softDeleted: allDistributors.filter((d) => d.softDelete === true)
          .length,
      },
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
