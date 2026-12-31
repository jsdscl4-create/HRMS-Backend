import {
  DEFAULT_SELLER,
  buildTaxRows,
  sumTaxTotals,
} from "./taxReport.algorithm.js";
import { taxReportRepository as repo } from "./taxReport.repository.js";

/**
 * Tax Report — FBR-style sales tax invoice rows.
 * Merge + GST / further-tax / KG qty on server (parity with JS-ERP TaxReportPopup).
 */
export const taxReportService = async (body) => {
  const { startDate, endDate, storeIds } = body;

  const invoices = await repo.findInvoices({ startDate, endDate, storeIds });
  const { products, parties } = await repo.loadLookups(invoices);
  const seller = { ...DEFAULT_SELLER };
  const rows = buildTaxRows(invoices, products, parties, seller);
  const totals = sumTaxTotals(rows);

  return {
    meta: {
      startDate,
      endDate,
      storeIds: storeIds || [],
      rowCount: rows.length,
      invoiceCount: invoices.length,
      seller,
    },
    rows,
    totals,
  };
};
