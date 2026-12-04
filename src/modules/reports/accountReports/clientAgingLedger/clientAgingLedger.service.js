import {
  clientAgingLedgerAgingStart,
  clientAgingLedgerMinAmount,
  clientAgingLedgerMinInvoiceAging,
  clientAgingLedgerNoStoreValues,
} from "../../../../constants/ClientAgingLedger.constants.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { ClientAgingLedgerRepository } from "./clientAgingLedger.repository.js";

const repo = new ClientAgingLedgerRepository();

const AMOUNT_KEYS = ["aging", "pendingPayment", "ledger", "knockoff", "difference"];

const emptyTotals = () => Object.fromEntries(AMOUNT_KEYS.map((key) => [key, 0]));

const text = (value) => String(value ?? "").trim();

/** "" / "0" / null all mean the line has no department. */
const normalizeStore = (storeId) => {
  const id = text(storeId);
  return clientAgingLedgerNoStoreValues.includes(id) ? "" : id;
};

/**
 * Difference = (Aging + Pending) + Knockoff − Ledger.
 * A negative ledger is an advance, so it is added instead of subtracted.
 */
const differenceOf = ({ aging, pendingPayment, knockoff, ledger }) => {
  const base = aging + pendingPayment + knockoff;
  return ledger < 0 ? base + ledger : base - ledger;
};

const sumRefs = (refs, cheques) => {
  const seen = new Map();
  for (const ref of refs) {
    const bucket = cheques.get(ref);
    if (!bucket) continue;
    for (const [id, entry] of bucket) seen.set(id, entry.amount);
  }
  let total = 0;
  for (const amount of seen.values()) total += amount;
  return total;
};

export const clientAgingLedgerService = async (body = {}) => {
  const { startDate, endDate } = body;
  const stores = body.stores || [];
  const selectedClients = body.clients || [];
  const storeSet = new Set(stores);

  const meta = {
    companyName: "Pearl Dynamics",
    reportTitle: labels.clientAgingLedger,
    generatedAt: new Date().toISOString(),
    startDate,
    endDate,
    agingFrom: clientAgingLedgerAgingStart,
    stores,
  };

  const parties = await repo.findParties(selectedClients);
  const clientValues = oidList([...parties.keys()]);
  if (!clientValues.length) {
    return { hasData: false, meta, rows: [], totals: emptyTotals(), summary: { clients: 0 } };
  }

  const [
    salesInvoices,
    distributorInvoices,
    openingInvoices,
    opening,
    scanOpening,
    pending,
    pool,
    credit,
  ] = await Promise.all([
    repo.findSalesInvoices({ endDate, stores, clients: selectedClients }),
    repo.findDistributorInvoices({ endDate, stores, clients: selectedClients }),
    repo.findOpeningInvoices({ endDate, stores }),
    repo.findOpening(startDate),
    repo.findOpening(clientAgingLedgerAgingStart),
    repo.sumPendingReceipts({ startDate, endDate, clientValues }),
    repo.findKnockoffPool([...parties.keys()]),
    repo.sumCreditBalance({ endDate, clientValues }),
  ]);
  const [ledgerVouchers, scanVouchers] = await Promise.all([
    repo.sumVoucherLedger({
      from: opening.openingStart || startDate,
      to: endDate,
      clientValues,
    }),
    repo.sumVoucherLedger({
      from: scanOpening.openingStart || clientAgingLedgerAgingStart,
      to: endDate,
      clientValues,
    }),
  ]);

  // Figures shown on the report, per client.
  const figures = new Map();
  const figure = (clientId) => {
    let entry = figures.get(clientId);
    if (!entry) {
      entry = { aging: 0, pendingPayment: 0, ledger: 0, knockoff: 0, storeIds: new Set() };
      figures.set(clientId, entry);
    }
    return entry;
  };
  const accountFor = (clientId) =>
    parties.has(clientId) ? figure(clientId) : null;

  // Which clients get a row: the old report listed every client that had an
  // aging, ledger (from the aging start) or credit figure per department.
  const scan = new Map();
  const scanFigure = (clientId, storeId, field, amount) => {
    if (!parties.has(clientId)) return;
    let perStore = scan.get(clientId);
    if (!perStore) {
      perStore = new Map();
      scan.set(clientId, perStore);
    }
    let entry = perStore.get(storeId);
    if (!entry) {
      entry = { aging: 0, ledger: 0, knockoff: 0 };
      perStore.set(storeId, entry);
    }
    entry[field] += amount;
  };
  const scanScope = (storeId) => !storeSet.size || !storeId || storeSet.has(storeId);

  // Aging — open invoices (sales + distributor + opening), unrealised cheques added back.
  const invoices = [
    ...salesInvoices,
    ...distributorInvoices,
    ...openingInvoices,
  ].filter((invoice) => parties.has(invoice.clientId));
  const cheques = await repo.findUnusedCheques([
    ...new Set(invoices.flatMap((invoice) => invoice.refs)),
  ]);
  for (const invoice of invoices) {
    const aging = invoice.remaining + sumRefs(invoice.refs, cheques);
    if (aging <= clientAgingLedgerMinInvoiceAging) continue;
    const storeId = normalizeStore(invoice.storeId);
    figure(invoice.clientId).aging += aging;
    scanFigure(invoice.clientId, storeId, "aging", aging);
  }

  // Pending payment — receipts waiting to be realised, limited to the departments.
  for (const row of pending) {
    const storeId = normalizeStore(row.storeId);
    if (storeSet.size && !storeSet.has(storeId)) continue;
    const entry = accountFor(row.clientId);
    if (!entry || !row.credit) continue;
    entry.pendingPayment += row.credit;
  }

  // Ledger — opening balance + vouchers, always across every department.
  for (const line of opening.lines) {
    const entry = accountFor(text(line.Client));
    if (!entry) continue;
    entry.ledger += Number(line.Debit || 0) - Number(line.Credit || 0);
  }
  for (const row of ledgerVouchers) {
    const entry = accountFor(row.clientId);
    if (!entry) continue;
    entry.ledger += row.debit - row.credit;
  }

  // Row scan — ledger from the aging start, per department.
  for (const line of scanOpening.lines) {
    const storeId = text(line.Store);
    if (!scanScope(storeId)) continue;
    scanFigure(
      text(line.Client),
      storeId,
      "ledger",
      Number(line.Debit || 0) - Number(line.Credit || 0),
    );
  }
  for (const row of scanVouchers) {
    const storeId = text(row.storeId);
    if (!scanScope(storeId)) continue;
    scanFigure(row.clientId, storeId, "ledger", row.debit - row.credit);
  }
  for (const row of credit) {
    const storeId = text(row.storeId);
    if (!scanScope(storeId)) continue;
    scanFigure(row.clientId, storeId, "knockoff", row.open);
  }

  // Knockoff — the pool's open credit. A line from a department that was not
  // picked is dropped; a line with no department stays.
  for (const row of pool) {
    if (storeSet.size && row.storeId && !storeSet.has(row.storeId)) continue;
    const entry = accountFor(row.clientId);
    if (entry) entry.knockoff += row.open;
  }

  // Build the list of clients that get a row.
  const rowStores = new Map();
  for (const [clientId, perStore] of scan) {
    for (const [storeId, entry] of perStore) {
      const diff = entry.aging + entry.knockoff - entry.ledger;
      const shown = [entry.aging, entry.ledger, entry.knockoff, diff].some(
        (value) => Math.abs(value) > clientAgingLedgerMinAmount,
      );
      if (!shown) continue;
      if (!rowStores.has(clientId)) rowStores.set(clientId, new Set());
      rowStores.get(clientId).add(normalizeStore(storeId));
    }
  }
  for (const [clientId, entry] of figures) {
    // A pending receipt alone is enough to list the client.
    if (entry.pendingPayment && !rowStores.has(clientId)) {
      rowStores.set(clientId, new Set());
    }
  }

  const storeNames = await repo.findStoreNames(
    [...rowStores.values()].flatMap((ids) => [...ids].filter(Boolean)),
  );

  // Totals add the exact figures (rounding each row first drifts by a few paisa).
  const exact = emptyTotals();
  const rows = [...rowStores]
    .map(([clientId, storeIds]) => {
      const client = parties.get(clientId);
      const entry = figure(clientId);
      const amounts = {
        aging: entry.aging,
        pendingPayment: entry.pendingPayment,
        ledger: entry.ledger,
        knockoff: entry.knockoff,
      };
      const difference = differenceOf(amounts);
      for (const key of AMOUNT_KEYS) {
        exact[key] += key === "difference" ? difference : amounts[key];
      }
      return {
        clientId,
        clientCode: client.code,
        clientName: client.name,
        storeNames: [...storeIds]
          .filter(Boolean)
          .map((id) => storeNames.get(id) || id)
          .sort((a, b) => a.localeCompare(b)),
        noStore: storeIds.has(""),
        aging: money(amounts.aging),
        pendingPayment: money(amounts.pendingPayment),
        ledger: money(amounts.ledger),
        knockoff: money(amounts.knockoff),
        difference: money(difference),
      };
    })
    .sort(
      (a, b) =>
        Math.abs(b.difference) - Math.abs(a.difference) ||
        a.clientName.localeCompare(b.clientName),
    )
    .map((row, index) => ({ index: index + 1, ...row }));

  const totals = Object.fromEntries(
    AMOUNT_KEYS.map((key) => [key, money(exact[key])]),
  );

  return {
    hasData: rows.length > 0,
    meta,
    rows,
    totals,
    summary: { clients: rows.length },
  };
};
