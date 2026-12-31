import {
  buildDcRows,
  dcStatusMatch,
  sumRowTotals,
} from "./dcReport.algorithm.js";
import { dcReportRepository as repo } from "./dcReport.repository.js";

/**
 * DC Report — optimized server rows (Detail / ProductSummary / Summary).
 * Parity with JS-ERP GET /DcOrder/report (getDcQtyReport).
 */
export const dcReportService = async (body) => {
  const {
    startDate,
    endDate,
    view,
    status,
    products,
    distributors,
    location,
    store,
    storeIds,
    city,
  } = body;

  let distributorIds = [...(distributors || [])].map(String);

  if (city) {
    const inCity = await repo.findDistributorIdsByCity(city);
    const citySet = new Set(inCity);
    distributorIds = distributorIds.length
      ? distributorIds.filter((id) => citySet.has(id))
      : inCity;
    if (distributorIds.length === 0) {
      return {
        meta: {
          startDate,
          endDate,
          view,
          status,
          rowCount: 0,
        },
        rows: [],
        totals: sumRowTotals([]),
      };
    }
  }

  const summaryView = view === "ProductSummary" || view === "Summary";
  const wanted = String(status || "Delivered").trim().toLowerCase();
  const statusKey =
    summaryView && wanted !== "cancel" && wanted !== "all"
      ? "deliveredinvoiced"
      : status;

  const docs = await repo.findDocs({
    startDate,
    endDate,
    statusMatch: dcStatusMatch(statusKey),
    distributorIds,
    locationId: location,
    storeId: store,
    storeIds,
    productIds: products,
    filterProducts: view !== "Summary" && (products || []).length > 0,
  });

  const lookups = await repo.loadLookups(docs);
  const rows = buildDcRows(docs, view, products || [], lookups);
  const totals = sumRowTotals(rows);

  return {
    meta: {
      startDate,
      endDate,
      view,
      status,
      rowCount: rows.length,
      documentCount: docs.length,
    },
    rows,
    totals,
  };
};
