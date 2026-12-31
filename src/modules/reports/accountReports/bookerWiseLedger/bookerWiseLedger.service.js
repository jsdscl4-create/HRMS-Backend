import {
  bookerWiseLedgerDefaultClientLimit,
  bookerWiseLedgerDefaultLimit,
  bookerWiseLedgerExportBatch,
} from "../../../../constants/BookerWiseLedger.constants.js";
import { AppError } from "../../../../errors/AppError.js";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { reportScopeBlocksAll } from "../../../../utils/reportScope.js";
import { money } from "../../../../utils/number.js";
import { createBookerWiseLedgerWriter } from "./bookerWiseLedger.export.js";
import {
  BookerWiseLedgerRepository,
  dayBefore,
  textOf,
} from "./bookerWiseLedger.repository.js";

const repo = new BookerWiseLedgerRepository();

const formatLedgerDate = (dateString) => {
  const raw = textOf(dateString);
  if (!/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw;
  const date = new Date(raw.slice(0, 10));
  if (Number.isNaN(date.getTime())) return raw;
  return date
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .replace(",", "");
};

const matchesSearch = (row, search) => {
  const needle = textOf(search).toLowerCase();
  if (!needle) return true;
  return [row.voucherNo, row.refNo, row.narration, row.date].some((value) =>
    textOf(value).toLowerCase().includes(needle),
  );
};

const compareRows = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  if (sortBy === "date") {
    const result = String(a.dateRaw ?? "").localeCompare(String(b.dateRaw ?? ""));
    if (result) return result * dir;
  }
  if (typeof a[sortBy] === "number" && typeof b[sortBy] === "number") {
    return (a[sortBy] - b[sortBy]) * dir;
  }
  const result = String(a[sortBy] ?? "").localeCompare(
    String(b[sortBy] ?? ""),
    undefined,
    { numeric: true, sensitivity: "base" },
  );
  if (result) return result * dir;
  return String(a.voucherNo ?? "").localeCompare(String(b.voucherNo ?? ""));
};

const ensureClient = (map, clientId) => {
  if (!map.has(clientId)) {
    map.set(clientId, {
      clientId,
      openingBalance: 0,
      transactions: [],
    });
  }
  return map.get(clientId);
};

const buildLedgers = async (filters) => {
  await repo.ensureIndexes();

  const booker = await repo.findBookerById(filters.orderBookerId);
  if (!booker) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.orderBookerNotFound || "Order booker not found");
  }

  const distributors = await repo.findDistributorsByBooker(filters.orderBookerId);
  const distributorIds = distributors.map((doc) => String(doc._id));
  if (!distributorIds.length) {
    return {
      booker: {
        id: String(booker._id),
        name: textOf(booker.OrderBookerName),
      },
      openingAsOn: dayBefore(filters.startDate),
      clients: [],
      clientMap: new Map(),
    };
  }

  const openingDoc = await repo.findOpeningForStart(filters.startDate);
  const openingStart = openingDoc?.DateStart || null;
  const openingAsOn = dayBefore(filters.startDate);
  const clientIdSet = new Set(distributorIds);

  const beforeFrom = openingStart || null;
  const [beforeRows, periodRows] = await Promise.all([
    beforeFrom
      ? repo.findGroupedVoucherRows({
          clientIds: distributorIds,
          dateFrom: beforeFrom,
          dateTo: openingAsOn,
        })
      : Promise.resolve([]),
    repo.findGroupedVoucherRows({
      clientIds: distributorIds,
      dateFrom: filters.startDate,
      dateTo: filters.endDate,
    }),
  ]);

  const map = new Map();

  // Year opening ClientData → opening balance (Debit - Credit)
  for (const line of openingDoc?.ClientData || []) {
    const clientId = textOf(line.Client);
    if (!clientId || !clientIdSet.has(clientId)) continue;
    const debit = money(line.Debit);
    const credit = money(line.Credit);
    if (!debit && !credit) continue;
    const acc = ensureClient(map, clientId);
    acc.openingBalance = money(acc.openingBalance + debit - credit);
  }

  // Before-period vouchers → opening balance
  for (const row of beforeRows) {
    const clientId = textOf(row.clientId);
    if (!clientId || !clientIdSet.has(clientId)) continue;
    const debit = money(row.debit);
    const credit = money(row.credit);
    if (!debit && !credit) continue;
    const acc = ensureClient(map, clientId);
    acc.openingBalance = money(acc.openingBalance + debit - credit);
  }

  // Period vouchers → display rows with running balance
  for (const row of periodRows) {
    const clientId = textOf(row.clientId);
    if (!clientId || !clientIdSet.has(clientId)) continue;
    const debit = money(row.debit);
    const credit = money(row.credit);
    if (!debit && !credit) continue;
    const acc = ensureClient(map, clientId);
    const dateRaw = textOf(row.date).slice(0, 10);
    acc.transactions.push({
      dateRaw,
      date: formatLedgerDate(dateRaw),
      voucherNo: textOf(row.voucherNo),
      refNo: textOf(row.refNo),
      narration: textOf(row.narration),
      debit,
      credit,
      balance: 0,
    });
  }

  const cityIds = distributors
    .map((doc) => textOf(doc.City))
    .filter(Boolean);
  const cities = await repo.findCitiesByIds(cityIds);
  const cityById = new Map(
    cities.map((doc) => [String(doc._id), textOf(doc.CityName)]),
  );
  const distributorById = new Map(
    distributors.map((doc) => [String(doc._id), doc]),
  );

  const clients = [];
  for (const [clientId, acc] of map.entries()) {
    acc.transactions.sort((a, b) => {
      const byDate = String(a.dateRaw).localeCompare(String(b.dateRaw));
      if (byDate) return byDate;
      return String(a.voucherNo).localeCompare(String(b.voucherNo));
    });

    let running = money(acc.openingBalance);
    let totalDebit = 0;
    let totalCredit = 0;
    for (const txn of acc.transactions) {
      running = money(running + txn.debit - txn.credit);
      txn.balance = running;
      totalDebit = money(totalDebit + txn.debit);
      totalCredit = money(totalCredit + txn.credit);
    }

    const dist = distributorById.get(clientId);
    clients.push({
      clientId,
      clientName: textOf(dist?.DistrbutorName) || clientId,
      city: cityById.get(textOf(dist?.City)) || "",
      openingBalance: money(acc.openingBalance),
      totalDebit,
      totalCredit,
      closingBalance: running,
      transactionCount: acc.transactions.length,
      transactions: acc.transactions,
    });
  }

  clients.sort((a, b) =>
    String(a.clientName).localeCompare(String(b.clientName)),
  );

  return {
    booker: {
      id: String(booker._id),
      name: textOf(booker.OrderBookerName),
    },
    openingAsOn,
    clients,
  };
};

const publicTxn = (row) => {
  const { dateRaw, ...rest } = row;
  return rest;
};

export const bookerWiseLedgerService = async (filters = {}) => {
  if (reportScopeBlocksAll(filters)) {
    return {
      status: true,
      hasData: false,
      message: "No booker wise ledger rows found for the selected filters.",
      booker: null,
      period: {
        startDate: filters.startDate,
        endDate: filters.endDate,
        openingAsOn: "",
      },
      meta: {
        startDate: filters.startDate,
        endDate: filters.endDate,
      },
      clients: [],
      clientTotal: 0,
      selectedClientId: null,
      selectedClient: null,
      transactions: [],
      data: [],
      page: filters.page || 1,
      limit: filters.limit || 0,
      total: 0,
    };
  }
  const built = await buildLedgers(filters);
  const page = filters.page || 1;
  const limit = filters.limit || bookerWiseLedgerDefaultLimit;
  const clientPage = filters.clientPage || 1;
  const clientLimit = filters.clientLimit || bookerWiseLedgerDefaultClientLimit;

  const allClients = built.clients;
  const clientTotal = allClients.length;

  let selectedClientId = filters.clientId
    ? String(filters.clientId)
    : allClients[0]?.clientId || null;

  if (
    selectedClientId &&
    !allClients.some((client) => client.clientId === selectedClientId)
  ) {
    selectedClientId = allClients[0]?.clientId || null;
  }

  const selected = allClients.find(
    (client) => client.clientId === selectedClientId,
  );

  let transactions = selected?.transactions || [];
  if (filters.search) {
    transactions = transactions.filter((row) =>
      matchesSearch(row, filters.search),
    );
  }
  transactions = [...transactions].sort((a, b) =>
    compareRows(a, b, filters.sortBy || "date", filters.sortDir || "asc"),
  );

  const total = transactions.length;
  const start = (page - 1) * limit;
  const pageRows = transactions.slice(start, start + limit).map(publicTxn);

  const clientStart = (clientPage - 1) * clientLimit;
  const clientSummaries = allClients
    .slice(clientStart, clientStart + clientLimit)
    .map(
      ({
        clientId,
        clientName,
        city,
        openingBalance,
        totalDebit,
        totalCredit,
        closingBalance,
        transactionCount,
      }) => ({
        clientId,
        clientName,
        city,
        openingBalance,
        totalDebit,
        totalCredit,
        closingBalance,
        transactionCount,
      }),
    );

  const totals = selected
    ? {
        openingBalance: selected.openingBalance,
        totalDebit: selected.totalDebit,
        totalCredit: selected.totalCredit,
        closingBalance: selected.closingBalance,
        count: selected.transactionCount,
      }
    : {
        openingBalance: 0,
        totalDebit: 0,
        totalCredit: 0,
        closingBalance: 0,
        count: 0,
      };

  // Search-filtered totals still use full client totals per prompt
  // ("totals for selected client from FULL that-client filtered set"
  // — search is optional filter; keep header totals as full client)

  return {
    status: true,
    hasData: clientTotal > 0,
    message: clientTotal
      ? labels.bookerWiseLedgerFetchedSuccessfully
      : "No booker wise ledger rows found for the selected filters.",
    booker: built.booker,
    period: {
      startDate: filters.startDate,
      endDate: filters.endDate,
      openingAsOn: built.openingAsOn,
    },
    meta: {
      companyName: labels.companyName || "Pearl Dynamics",
      reportTitle: labels.bookerWiseLedger || "Booker Wise Ledger",
      generatedAt: new Date().toISOString(),
      startDate: filters.startDate,
      endDate: filters.endDate,
      openingAsOn: built.openingAsOn,
      printedBy: textOf(filters.printedBy),
      bookerName: built.booker?.name || "",
      bookerId: built.booker?.id || "",
    },
    clients: clientSummaries,
    clientTotal,
    clientPage,
    clientLimit,
    selectedClientId,
    selectedClient: selected
      ? {
          clientId: selected.clientId,
          clientName: selected.clientName,
          city: selected.city,
          openingBalance: selected.openingBalance,
          totalDebit: selected.totalDebit,
          totalCredit: selected.totalCredit,
          closingBalance: selected.closingBalance,
          transactionCount: selected.transactionCount,
        }
      : null,
    transactions: pageRows,
    data: pageRows,
    page,
    limit,
    total,
    totals,
  };
};

export const bookerWiseLedgerExportService = async (filters, res) => {
  const built = await buildLedgers(filters);
  const clients = built.clients.map((client) => ({
    clientId: client.clientId,
    clientName: client.clientName,
    city: client.city,
    openingBalance: client.openingBalance,
    totalDebit: client.totalDebit,
    totalCredit: client.totalCredit,
    closingBalance: client.closingBalance,
    transactionCount: client.transactionCount,
    transactions: client.transactions.map(publicTxn),
  }));

  const writer = createBookerWiseLedgerWriter(filters.format || "xlsx", res);
  await writer.writeMeta({
    booker: built.booker,
    period: {
      startDate: filters.startDate,
      endDate: filters.endDate,
      openingAsOn: built.openingAsOn,
    },
    printedBy: textOf(filters.printedBy),
  });

  for (let i = 0; i < clients.length; i += bookerWiseLedgerExportBatch) {
    await writer.write(clients.slice(i, i + bookerWiseLedgerExportBatch));
  }

  await writer.end({
    clientTotal: clients.length,
    clients,
  });
};
