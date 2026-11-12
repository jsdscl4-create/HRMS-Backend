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

/** "" / "0" / null all mean the line has no department. */
const normalizeStore = (storeId) => {
  const id = String(storeId ?? "").trim();
  return clientAgingLedgerNoStoreValues.includes(id) ? "" : id;
};

/**
 * Difference = (Aging + Pending) + Knockoff − Ledger.
 * A negative ledger is an advance, so it is added instead of subtracted.
 */
const differenceOf = ({ aging, pendingPayment, knockoff, ledger }) => {
  const base = aging + pendingPayment + knockoff;
  return money(ledger < 0 ? base + ledger : base - ledger);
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
  const inScope = (storeId) =>
    !storeSet.size || !storeId || storeSet.has(storeId);

  const meta = {
    companyName: "Pearl Dynamics",
    reportTitle: labels.clientAgingLedger,
    generatedAt: new Date().toISOString(),
    startDate,
    endDate,
    agingFrom: clientAgingLedgerAgingStart,
    stores,
  };

  const distributors = await repo.findDistributors(selectedClients);
  const clientValues = oidList([...distributors.keys()]);
  if (!clientValues.length) {
    return { hasData: false, meta, rows: [], totals: emptyTotals(), summary: { clients: 0 } };
  }

  const [distributorInvoices, openingInvoices, opening, pending, knockoff] =
    await Promise.all([
      repo.findDistributorInvoices({
        endDate,
        stores,
        clients: selectedClients,
      }),
      repo.findOpeningInvoices({ endDate, stores }),
      repo.findOpening(startDate),
      repo.sumPendingReceipts({ startDate, endDate, clientValues }),
      repo.sumKnockoff({ endDate, clientValues }),
    ]);
  const ledgerVouchers = await repo.sumVoucherLedger({
    from: opening.openingStart || startDate,
    to: endDate,
    clientValues,
  });

  const accounts = new Map();
  const account = (clientId) => {
    let entry = accounts.get(clientId);
    if (!entry) {
      entry = {
        aging: 0,
        pendingPayment: 0,
        ledger: 0,
        knockoff: 0,
        storeIds: new Set(),
      };
      accounts.set(clientId, entry);
    }
    return entry;
  };
  /** Only clients being reported (distributors) take part. */
  const accountFor = (clientId) =>
    distributors.has(clientId) ? account(clientId) : null;
  const mark = (entry, storeId) => entry.storeIds.add(storeId);

  // Aging — open invoices, cheques not yet realised are added back.
  const invoices = [...distributorInvoices, ...openingInvoices].filter(
    (invoice) => distributors.has(invoice.clientId),
  );
  const cheques = await repo.findUnusedCheques([
    ...new Set(invoices.flatMap((invoice) => invoice.refs)),
  ]);
  for (const invoice of invoices) {
    const aging = invoice.remaining + sumRefs(invoice.refs, cheques);
    if (aging <= clientAgingLedgerMinInvoiceAging) continue;
    const entry = account(invoice.clientId);
    entry.aging += aging;
    mark(entry, normalizeStore(invoice.storeId));
  }

  // Pending payment — receipts waiting to be realised, limited to the departments.
  for (const row of pending) {
    const storeId = normalizeStore(row.storeId);
    if (storeSet.size && !storeSet.has(storeId)) continue;
    const entry = accountFor(row.clientId);
    if (!entry || !row.credit) continue;
    entry.pendingPayment += row.credit;
    mark(entry, storeId);
  }

  // Ledger — opening balance + vouchers, always across every department.
  for (const line of opening.lines) {
    const entry = accountFor(String(line.Client ?? ""));
    if (!entry) continue;
    const storeId = normalizeStore(line.store ?? line.Store);
    entry.ledger += Number(line.Debit || 0) - Number(line.Credit || 0);
    if (inScope(storeId)) mark(entry, storeId);
  }
  for (const row of ledgerVouchers) {
    const entry = accountFor(row.clientId);
    if (!entry) continue;
    const storeId = normalizeStore(row.storeId);
    entry.ledger += row.debit - row.credit;
    if (inScope(storeId)) mark(entry, storeId);
  }

  // Knockoff — open credit, limited to the departments like pending payment.
  for (const row of knockoff) {
    const storeId = normalizeStore(row.storeId);
    if (storeSet.size && !storeSet.has(storeId)) continue;
    const entry = accountFor(row.clientId);
    if (!entry || !row.open) continue;
    entry.knockoff += row.open;
    mark(entry, storeId);
  }

  const storeNames = await repo.findStoreNames(
    [...accounts.values()].flatMap((entry) =>
      [...entry.storeIds].filter(Boolean),
    ),
  );

  const rows = [...accounts]
    .map(([clientId, entry]) => {
      const client = distributors.get(clientId);
      const figures = {
        aging: money(entry.aging),
        pendingPayment: money(entry.pendingPayment),
        ledger: money(entry.ledger),
        knockoff: money(entry.knockoff),
      };
      return {
        clientId,
        clientCode: client.code,
        clientName: client.name,
        storeNames: [...entry.storeIds]
          .filter(Boolean)
          .map((id) => storeNames.get(id) || id)
          .sort((a, b) => a.localeCompare(b)),
        noStore: entry.storeIds.has(""),
        ...figures,
        difference: differenceOf(figures),
      };
    })
    .filter((row) =>
      AMOUNT_KEYS.some((key) => Math.abs(row[key]) > clientAgingLedgerMinAmount),
    )
    .sort(
      (a, b) =>
        Math.abs(b.difference) - Math.abs(a.difference) ||
        a.clientName.localeCompare(b.clientName),
    )
    .map((row, index) => ({ index: index + 1, ...row }));

  const totals = emptyTotals();
  for (const row of rows) {
    for (const key of AMOUNT_KEYS) totals[key] = money(totals[key] + row[key]);
  }

  return {
    hasData: rows.length > 0,
    meta,
    rows,
    totals,
    summary: { clients: rows.length },
  };
};
