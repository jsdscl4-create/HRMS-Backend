import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { InvoiceAgingRepository } from "./invoiceAging.repository.js";

const repo = new InvoiceAgingRepository();
const DAY_MS = 24 * 60 * 60 * 1000;

const agingDays = (dateStr, asOf = new Date()) => {
  if (!dateStr) return 0;
  const start = new Date(dateStr);
  if (!Number.isFinite(start.getTime())) return 0;
  const end = new Date(asOf);
  end.setHours(23, 59, 59, 999);
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / DAY_MS));
};

const emptyTotals = () => ({
  totalAmount: 0,
  receivedAmount: 0,
  remainingAmount: 0,
  netAmount: 0,
  lineCount: 0,
});

export const invoiceAgingService = async (body = {}) => {
  const {
    startDate,
    endDate,
    stores,
    clients,
    distributors,
    separateCheque,
    withRemarks,
  } = body;

  const hasClients = Boolean(clients?.length);
  const hasDistributors = Boolean(distributors?.length);
  // Nothing picked → everything. Otherwise each source only runs when its own
  // party type was picked (customers → sales/opening, distributors → DSL).
  const noPartyFilter = !hasClients && !hasDistributors;
  const includeSales = noPartyFilter || hasClients;
  const includeDistributors = noPartyFilter || hasDistributors;

  const meta = {
    companyName: "Pearl Dynamics",
    reportTitle: labels.invoiceAging || "Invoice Aging",
    generatedAt: new Date().toISOString(),
    startDate,
    endDate,
    stores: stores || [],
    clients: clients || [],
    distributors: distributors || [],
    separateCheque: Boolean(separateCheque),
    withRemarks,
  };

  const [salesRows, openingRows, distributorRows] = await Promise.all([
    includeSales
      ? repo.findSalesRows({
          startDate,
          endDate,
          stores,
          clients,
          separateCheque,
          withRemarks,
        })
      : Promise.resolve([]),
    // Opening lines have no store on the model — keep lines with matching client.
    includeSales
      ? repo.findOpeningRows({
          startDate,
          endDate,
          clients,
          withRemarks,
        })
      : Promise.resolve([]),
    includeDistributors
      ? repo.findDistributorRows({
          startDate,
          endDate,
          stores,
          distributors,
          separateCheque,
          withRemarks,
        })
      : Promise.resolve([]),
  ]);

  // Opening rows have no reliable Store — drop them when department filter is set
  // unless the opening line itself carries a Store in the filtered set.
  const storeSet = new Set((stores || []).map(String));
  const filteredOpening = openingRows.filter((row) => {
    if (!row.storeId) return true;
    return storeSet.has(String(row.storeId));
  });

  const rawRows = [...filteredOpening, ...salesRows, ...distributorRows];

  if (!rawRows.length) {
    return {
      hasData: false,
      message: "No invoice aging data found for the selected filters.",
      meta,
      rows: [],
      totals: emptyTotals(),
      summary: {
        totalReceivable: 0,
        transactions: 0,
      },
    };
  }

  await repo.attachLookups(rawRows);

  const asOf = new Date();
  const rows = rawRows
    .sort(
      (a, b) =>
        String(a.date).localeCompare(String(b.date)) ||
        String(a.invoice).localeCompare(String(b.invoice)),
    )
    .map((row, index) => {
      const remaining = money(row.remainingAmount);
      return {
        index: index + 1,
        date: row.date,
        invoice: row.invoice,
        salesFlowRef: row.salesFlowRef || "",
        orderBookerName: row.orderBookerName || "",
        clientCode: row.clientCode || "",
        clientName: row.clientName || "",
        department: row.department || "",
        totalAmount: money(row.totalAmount),
        receivedAmount: money(row.receivedAmount),
        remainingAmount: remaining,
        days: agingDays(row.date, asOf),
        netAmount: remaining,
        remarks: row.remarks || "",
        source: row.source,
      };
    });

  const totals = emptyTotals();
  for (const row of rows) {
    totals.totalAmount = money(totals.totalAmount + row.totalAmount);
    totals.receivedAmount = money(totals.receivedAmount + row.receivedAmount);
    totals.remainingAmount = money(
      totals.remainingAmount + row.remainingAmount,
    );
    totals.netAmount = money(totals.netAmount + row.netAmount);
  }
  totals.lineCount = rows.length;

  return {
    hasData: true,
    meta,
    rows,
    totals,
    summary: {
      totalReceivable: totals.remainingAmount,
      transactions: rows.length,
    },
  };
};
