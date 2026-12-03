import {
  clientAgingLedgerAgingStart,
  clientAgingLedgerMinAmount,
  clientAgingLedgerMinInvoiceAging,
  clientAgingLedgerNoStoreValues,
} from "../../../../constants/ClientAgingLedger.constants.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { ensureKnockoffPoolIndexes } from "./clientAgingLedger.knockoffPool.js";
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
  const hasClientFilter = selectedClients.length > 0;

  const meta = {
    companyName: "Pearl Dynamics",
    reportTitle: labels.clientAgingLedger,
    generatedAt: new Date().toISOString(),
    startDate,
    endDate,
    agingFrom: clientAgingLedgerAgingStart,
    stores,
  };

  ensureKnockoffPoolIndexes().catch(() => {});

  const clientFilter = hasClientFilter ? selectedClients : [];

  // Phase 1 — invoices / pending / period opening (no full voucher corpus yet).
  const t1 = Date.now();
  const [opening, salesInvoices, distributorInvoices, openingInvoices, pending] =
    await Promise.all([
      repo.findOpening(startDate),
      repo.findSalesInvoices({ endDate, stores, clients: clientFilter }),
      repo.findDistributorInvoices({ endDate, stores, clients: clientFilter }),
      repo.findOpeningInvoices({ endDate, stores }),
      repo.sumPendingReceipts({
        startDate,
        endDate,
        clientValues: hasClientFilter ? oidList(selectedClients) : null,
      }),
    ]);

  const invoices = [
    ...salesInvoices,
    ...distributorInvoices,
    ...openingInvoices.filter((row) => {
      if (!hasClientFilter) return true;
      return selectedClients.some((id) => text(id) === text(row.clientId));
    }),
  ];

  const cheques = await repo.findUnusedCheques([
    ...new Set(invoices.flatMap((invoice) => invoice.refs)),
  ]);

  // Build aging first so heavy work only runs for clients that actually need a row.
  const agingByClient = new Map();
  const agingStores = new Map();
  for (const invoice of invoices) {
    const clientId = text(invoice.clientId);
    if (!clientId) continue;
    if (hasClientFilter && !selectedClients.some((id) => text(id) === clientId)) {
      continue;
    }
    const aging = invoice.remaining + sumRefs(invoice.refs, cheques);
    if (aging <= clientAgingLedgerMinInvoiceAging) continue;
    agingByClient.set(clientId, (agingByClient.get(clientId) || 0) + aging);
    if (!agingStores.has(clientId)) agingStores.set(clientId, new Set());
    agingStores.get(clientId).add(normalizeStore(invoice.storeId));
  }

  const pendingByClient = new Map();
  for (const row of pending) {
    const clientId = text(row.clientId);
    if (!clientId || !row.credit) continue;
    const storeId = normalizeStore(row.storeId);
    if (storeSet.size && storeId && !storeSet.has(storeId)) continue;
    pendingByClient.set(
      clientId,
      (pendingByClient.get(clientId) || 0) + row.credit,
    );
  }

  const heavyIds = new Set(
    hasClientFilter
      ? selectedClients.map(text).filter(Boolean)
      : [...agingByClient.keys(), ...pendingByClient.keys()],
  );

  console.log(
    `[client-aging-ledger] phase1 ${Date.now() - t1}ms invoices=${invoices.length} agingClients=${agingByClient.size} pendingClients=${pendingByClient.size} heavy=${heavyIds.size}`,
  );

  if (!heavyIds.size) {
    return {
      hasData: false,
      meta,
      rows: [],
      totals: emptyTotals(),
      summary: { clients: 0 },
    };
  }

  const heavyList = [...heavyIds];
  const clientValues = oidList(heavyList);
  const ledgerFrom = opening.openingStart || startDate;

  // Phase 2 — scoped to clients with open aging / pending only (all-clients fast path).
  // Ledger vouchers use the period opening → endDate window (not 2020→end full scan).
  const t2 = Date.now();
  const [parties, pool, ledgerVouchers] = await Promise.all([
    repo.findParties(heavyList),
    repo.findKnockoffPool(heavyList),
    repo.sumVoucherLedger({
      from: ledgerFrom,
      to: endDate,
      clientValues,
    }),
  ]);
  console.log(
    `[client-aging-ledger] phase2 ${Date.now() - t2}ms parties=${parties.size} pool=${pool.length} ledgerRows=${ledgerVouchers.length}`,
  );

  if (!parties.size) {
    return {
      hasData: false,
      meta,
      rows: [],
      totals: emptyTotals(),
      summary: { clients: 0 },
    };
  }

  const figures = new Map();
  const figure = (clientId) => {
    let entry = figures.get(clientId);
    if (!entry) {
      entry = {
        aging: 0,
        pendingPayment: 0,
        ledger: 0,
        knockoff: 0,
      };
      figures.set(clientId, entry);
    }
    return entry;
  };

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

  for (const [clientId, aging] of agingByClient) {
    if (!parties.has(clientId)) continue;
    figure(clientId).aging = aging;
  }
  for (const invoice of invoices) {
    const clientId = text(invoice.clientId);
    if (!parties.has(clientId)) continue;
    const aging = invoice.remaining + sumRefs(invoice.refs, cheques);
    if (aging <= clientAgingLedgerMinInvoiceAging) continue;
    scanFigure(clientId, normalizeStore(invoice.storeId), "aging", aging);
  }

  for (const [clientId, amount] of pendingByClient) {
    if (!parties.has(clientId)) continue;
    figure(clientId).pendingPayment = amount;
  }

  for (const line of opening.lines || []) {
    const clientId = text(line.Client);
    if (!parties.has(clientId)) continue;
    figure(clientId).ledger += Number(line.Debit || 0) - Number(line.Credit || 0);
  }
  for (const row of ledgerVouchers) {
    if (!parties.has(row.clientId)) continue;
    figure(row.clientId).ledger += row.debit - row.credit;
    const storeId = text(row.storeId);
    if (!storeSet.size || !storeId || storeSet.has(storeId)) {
      scanFigure(
        row.clientId,
        normalizeStore(storeId),
        "ledger",
        row.debit - row.credit,
      );
    }
  }

  for (const row of pool) {
    if (storeSet.size && row.storeId && !storeSet.has(row.storeId)) continue;
    if (!parties.has(row.clientId)) continue;
    figure(row.clientId).knockoff += row.open;
    scanFigure(
      row.clientId,
      normalizeStore(row.storeId),
      "knockoff",
      row.open,
    );
  }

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
    if (entry.pendingPayment && !rowStores.has(clientId)) {
      rowStores.set(clientId, new Set());
    }
    // Client with aging but scan filtered out still gets a row.
    if (entry.aging > clientAgingLedgerMinAmount && !rowStores.has(clientId)) {
      rowStores.set(clientId, agingStores.get(clientId) || new Set());
    }
  }

  const storeNames = await repo.findStoreNames(
    [...rowStores.values()].flatMap((ids) => [...ids].filter(Boolean)),
  );

  const exact = emptyTotals();
  const rows = [...rowStores]
    .map(([clientId, storeIds]) => {
      const client = parties.get(clientId);
      if (!client) return null;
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
    .filter(Boolean)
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
