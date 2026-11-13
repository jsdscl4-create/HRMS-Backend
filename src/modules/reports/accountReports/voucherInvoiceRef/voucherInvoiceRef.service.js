import { voucherInvoiceRefExportBatch } from "../../../../constants/VoucherInvoiceRef.constants.js";
import { asNum, round2 } from "../../../../utils/number.js";
import { VoucherInvoiceRefRepository } from "./voucherInvoiceRef.repository.js";
import { createVoucherInvoiceRefWriter } from "./voucherInvoiceRef.export.js";

const repo = new VoucherInvoiceRefRepository();

const text = (value) => String(value ?? "").trim();

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const emptyTotals = () => ({ credit: 0, debit: 0 });

/** Attach client name/code and a 1-based id after the final order. */
const enrich = (lines, clients, idFrom = 1) =>
  lines.map((line, offset) => {
    const client = clients.get(text(line.clientId)) || { name: "", code: "" };
    return {
      id: idFrom + offset,
      voucherNumber: text(line.voucherNumber),
      date: text(line.date),
      voucherType: text(line.voucherType),
      status: text(line.status),
      type: text(line.type),
      clientId: text(line.clientId),
      clientName: client.name,
      clientCode: client.code,
      clientRef2: text(line.clientRef2),
      ref: text(line.ref),
      credit: asNum(line.credit),
      debit: asNum(line.debit),
      chq: text(line.chq),
      narration: text(line.narration),
      store: text(line.store),
    };
  });

const compare = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  const left = a[sortBy];
  const right = b[sortBy];
  if (typeof left === "number" && typeof right === "number") {
    return (left - right) * dir;
  }
  const result = String(left ?? "").localeCompare(String(right ?? ""), undefined, {
    numeric: true,
    sensitivity: "base",
  });
  if (result) return result * dir;
  return (
    String(a.date).localeCompare(String(b.date)) ||
    String(a.voucherNumber).localeCompare(String(b.voucherNumber))
  );
};

const buildSearch = async (search) => {
  const needle = text(search);
  if (!needle) return null;
  const clientIds = await repo.findClientIdsBySearch(needle);
  return { pattern: escapeRegex(needle), clientIds };
};

const buildSpec = async (filters) => ({
  startDate: filters.startDate,
  endDate: filters.endDate,
  storeIds: (filters.stores || []).map(text).filter(Boolean),
  search: await buildSearch(filters.search),
});

export const voucherInvoiceRefQueryService = async (filters) => {
  const { page, limit, sortBy, sortDir } = filters;
  const spec = await buildSpec(filters);
  const withTotals = page === 1 || Boolean(filters.includeTotals);
  const sort = { sortBy, sortDir };

  // Client name/code sort needs the names first, so load the full set once.
  if (repo.needsClientSort(sortBy)) {
    const lines = await repo.findAll(spec, sort);
    const clients = await repo.loadClients([
      ...new Set(lines.map((line) => text(line.clientId))),
    ]);
    const rows = enrich(lines, clients).sort((a, b) =>
      compare(a, b, sortBy, sortDir),
    );
    // Re-number after the client sort so # matches what the user sees.
    rows.forEach((row, index) => {
      row.id = index + 1;
    });
    const totals = rows.reduce(
      (acc, row) => {
        acc.credit += row.credit;
        acc.debit += row.debit;
        return acc;
      },
      emptyTotals(),
    );
    const start = (page - 1) * limit;
    return {
      rows: rows.slice(start, start + limit),
      total: rows.length,
      totals: {
        credit: round2(totals.credit),
        debit: round2(totals.debit),
      },
      page,
      limit,
    };
  }

  const result = await repo.queryPage(spec, {
    skip: (page - 1) * limit,
    limit,
    withTotals,
    sort,
  });
  const clients = await repo.loadClients([
    ...new Set(result.rows.map((line) => text(line.clientId))),
  ]);
  const rows = enrich(result.rows, clients, (page - 1) * limit + 1);

  return {
    rows,
    total: result.total,
    totals: withTotals
      ? {
          credit: round2(result.totals?.credit),
          debit: round2(result.totals?.debit),
        }
      : null,
    page,
    limit,
  };
};

/** Streams every filtered line; memory stays flat whatever the size. */
export const voucherInvoiceRefExportService = async (filters, res) => {
  const spec = await buildSpec(filters);
  const sort = { sortBy: filters.sortBy, sortDir: filters.sortDir };
  const writer = createVoucherInvoiceRefWriter(filters.format, res);
  const sums = emptyTotals();
  let count = 0;
  let batch = [];

  const flush = async (lines) => {
    const clients = await repo.loadClients([
      ...new Set(lines.map((line) => text(line.clientId))),
    ]);
    const rows = enrich(lines, clients, count + 1);
    count += rows.length;
    for (const row of rows) {
      sums.credit += row.credit;
      sums.debit += row.debit;
    }
    await writer.write(rows);
  };

  for await (const line of repo.cursor(spec, sort, voucherInvoiceRefExportBatch)) {
    batch.push(line);
    if (batch.length >= voucherInvoiceRefExportBatch) {
      await flush(batch);
      batch = [];
    }
  }
  if (batch.length) await flush(batch);

  // Client-field export sort: re-load is already sorted by date; names are on the rows.
  // Excel/PDF callers that need client sort should pass sortBy=date (default).
  const totals = {
    credit: round2(sums.credit),
    debit: round2(sums.debit),
  };
  await writer.end({
    total: count,
    totals,
    totalsRow: { id: "TOTAL", credit: totals.credit },
  });
};
