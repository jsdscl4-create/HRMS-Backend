import { rcReportExportBatch } from "../../../constants/RcReport.constants.js";
import { labels } from "../../../labels/index.js";
import { asNum, round2 } from "../../../utils/number.js";
import { createRcReportWriter } from "./rcReport.export.js";
import { RcReportRepository } from "./rcReport.repository.js";
import { rcStatusLabel } from "./rcReport.status.js";

const repo = new RcReportRepository();
const text = (value) => String(value ?? "").trim();

const lineBoxes = (row, boxInCarton) => {
  const ctn = asNum(row.Ctn);
  const loose = asNum(row.LooseBox);
  const totalBox = asNum(row.TotalBox ?? row.Box);
  const bic = asNum(boxInCarton);
  const computed = ctn * (bic > 0 ? bic : 0) + loose;
  return computed > 0 ? computed : totalBox;
};

const enrichRow = (row, lookups, index) => {
  const product = lookups.productById.get(String(row.product || "")) || {
    productName: "Unknown Product",
    code: "N/A",
    Hscode: "",
    BoxinCarton: 0,
  };
  const Box = lineBoxes(row, product.BoxinCarton);
  // Intentional: Number(Box / BoxinCarton) || 0 — missing/0 divisor => 0
  const carton =
    product.BoxinCarton > 0 ? Number(Box / product.BoxinCarton) || 0 : 0;

  return {
    id: index,
    date: text(row.date),
    invoice: text(row.invoice),
    // Intentional fix: use SalesFlowRef (legacy popup read SalesflowRef => blank).
    SalesFlowRef: text(row.SalesFlowRef),
    code: product.code,
    productName: product.productName,
    // Intentional fix: map Hscode from product master.
    Hscode: product.Hscode || "",
    carton: round2(carton),
    Box: round2(Box),
    vendor: lookups.vendorById.get(String(row.Vendor || "")) || "Unknown Vendor",
    Location: lookups.locationById.get(String(row.Location || "")) || "N/A",
    Store: lookups.storeById.get(String(row.Store || "")) || "N/A",
    status: rcStatusLabel(row.PostStatus),
    PostStatus: row.PostStatus,
    productId: text(row.product),
  };
};

const matchesSearch = (row, search) => {
  const needle = text(search).toLowerCase();
  if (!needle) return true;
  return [
    row.invoice,
    row.SalesFlowRef,
    row.productName,
    row.code,
    row.Hscode,
    row.vendor,
    row.Location,
    row.Store,
    row.status,
    row.date,
  ].some((value) => text(value).toLowerCase().includes(needle));
};

const compare = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  if (sortBy === "invoice") {
    // Intentional: string localeCompare (Number(invoice) was NaN for non-numeric codes).
    const result = String(a.invoice).localeCompare(String(b.invoice), undefined, {
      numeric: true,
      sensitivity: "base",
    });
    if (result) return result * dir;
    return String(a.date).localeCompare(String(b.date)) * dir;
  }
  const left = a[sortBy];
  const right = b[sortBy];
  if (typeof left === "number" && typeof right === "number") {
    return (left - right) * dir;
  }
  return (
    String(left ?? "").localeCompare(String(right ?? ""), undefined, {
      numeric: true,
      sensitivity: "base",
    }) * dir
  );
};

const sumTotals = (rows) => {
  let totalBox = 0;
  let totalCartons = 0;
  for (const row of rows) {
    totalBox += row.Box || 0;
    totalCartons += row.carton || 0;
  }
  return {
    totalBox: round2(totalBox),
    totalCartons: round2(totalCartons),
    count: rows.length,
  };
};

const buildRows = async (filters) => {
  const raw = await repo.findRawLines(filters);
  const lookups = await repo.loadLookups(raw);
  const enriched = raw.map((row, index) => enrichRow(row, lookups, index + 1));
  const filtered = enriched.filter((row) => matchesSearch(row, filters.search));
  filtered.sort((a, b) => compare(a, b, filters.sortBy, filters.sortDir));
  filtered.forEach((row, index) => {
    row.id = index + 1;
  });
  return filtered;
};

export const rcReportService = async (filters = {}) => {
  const page = filters.page || 1;
  const limit = filters.limit || 100;
  const rows = await buildRows(filters);
  const totals = sumTotals(rows);
  const start = (page - 1) * limit;
  const pageRows = rows.slice(start, start + limit);

  return {
    status: true,
    hasData: rows.length > 0,
    message: rows.length
      ? labels.rcReportFetchedSuccessfully || "RC report fetched"
      : "No RC records found for the selected filters.",
    meta: {
      companyName: labels.companyName || "Pearl Dynamics",
      reportTitle: labels.rcReport || "RC Report",
      generatedAt: new Date().toISOString(),
      startDate: filters.startDate,
      endDate: filters.endDate,
      storeId: filters.storeId || null,
      locationId: filters.locationId || null,
      status: filters.status ?? "Both",
    },
    data: pageRows,
    rows: pageRows,
    page,
    limit,
    total: rows.length,
    totals,
  };
};

export const rcReportExportService = async (filters, res) => {
  const rows = await buildRows(filters);
  const totals = sumTotals(rows);
  const writer = createRcReportWriter(filters.format || "xlsx", res);

  for (let i = 0; i < rows.length; i += rcReportExportBatch) {
    await writer.write(rows.slice(i, i + rcReportExportBatch));
  }

  await writer.end({
    total: rows.length,
    totals,
    totalsRow: {
      invoice: "TOTAL",
      Box: totals.totalBox,
      carton: totals.totalCartons,
    },
  });
};
