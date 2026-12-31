import {
  buildOrderRows,
  orderStatusMatch,
  sumRowTotals,
} from "./orderReport.algorithm.js";
import { orderReportRepository as repo } from "./orderReport.repository.js";

/**
 * Order Report — optimized server rows (Detail / ProductSummary / Summary).
 * Parity with JS-ERP GET /DistributorSaleOrder/report (getOrderQtyReport).
 */
export const orderReportService = async (body) => {
  const {
    startDate,
    endDate,
    view,
    status,
    products,
    distributors,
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

  const docs = await repo.findDocs({
    startDate,
    endDate,
    statusMatch: orderStatusMatch(status),
    distributorIds,
    storeId: store,
    storeIds,
    productIds: products,
    filterProducts: view !== "Summary" && (products || []).length > 0,
  });

  const lookups = await repo.loadLookups(docs);
  const rows = buildOrderRows(docs, view, products || [], lookups);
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
