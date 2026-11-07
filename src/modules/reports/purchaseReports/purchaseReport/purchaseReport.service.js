
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { idOf } from "../../../../utils/objectId.js";
import { PurchaseReportRepository } from "./purchaseReport.repository.js";
const repo = new PurchaseReportRepository();

const MAX_LIMIT = 5000;

const httpError = (message, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

// "all" / "" / undefined  ->  no filter
const cleanFilter = (v) => (v && v !== "all" ? v : undefined);

const toBool = (v) => {
  if (v === true || v === "true") return true;
  if (v === false || v === "false") return false;
  return undefined;
};

const card = (doc, nameKey, extra = {}) => {
  if (!doc?._id) return null;
  return {
    _id: idOf(doc._id),
    code: doc.code || "",
    name: doc[nameKey] || "",
    ...extra,
  };
};

// build card() once per unique document instead of once per line
const memoCard = (nameKey, extra) => {
  const cache = new Map();
  return (doc) => {
    const key = doc?._id ? String(doc._id) : null;
    if (!key) return card(doc, nameKey);
    let hit = cache.get(key);
    if (!hit) {
      hit = card(doc, nameKey, extra?.(doc));
      cache.set(key, hit);
    }
    return hit;
  };
};

const sumMoney = (rows, key) =>
  rows.reduce((total, row) => money(total + money(row[key])), 0);

/**
 * Some departments store Discount/GST only on the invoice header, with line
 * PurchaseData.discount / PurchaseData.Gst left at 0. When line totals are 0,
 * spread the header amounts across lines by gross share so every summary view
 * (detail / invoice / product) stays consistent with the old report.
 */
const applyInvoiceHeaderTax = (rows) => {
  const byInvoice = new Map();
  for (const row of rows) {
    const key = String(row.invoiceId || row.invoice || "");
    if (!key) continue;
    const group = byInvoice.get(key);
    if (group) group.push(row);
    else byInvoice.set(key, [row]);
  }

  for (const group of byInvoice.values()) {
    const headerDisc = money(group[0].invoiceDiscount);
    const headerGst = money(group[0].invoiceGST);
    const lineDisc = sumMoney(group, "discount");
    const lineGst = sumMoney(group, "gst");
    const grossTotal = sumMoney(group, "grossAmount");

    if (grossTotal > 0) {
      const allocate = (field, headerTotal, lineTotal) => {
        if (lineTotal !== 0 || headerTotal === 0) return;
        let allocated = 0;
        for (let i = 0; i < group.length; i++) {
          const share =
            i === group.length - 1
              ? money(headerTotal - allocated)
              : money((headerTotal * money(group[i].grossAmount)) / grossTotal);
          group[i][field] = share;
          allocated = money(allocated + share);
        }
      };

      allocate("discount", headerDisc, lineDisc);
      allocate("gst", headerGst, lineGst);
    }

    // Invoice-level fields: keep on the first line only so detail totals
    // do not multiply Advance Tax / Total Amount by line count.
    const headerAdvance = money(group[0].advanceTax);
    const headerTotal = money(group[0].totalAmount);
    const lineNet = sumMoney(group, "netAmount");
    // Old report Net Amount is the invoice total:
    // line net − header Discount + header GST + Advance Tax.
    const invoiceNet =
      headerTotal || money(lineNet - headerDisc + headerGst + headerAdvance);
    const weights = group.map(
      (row) => money(row.netAmount) || money(row.grossAmount),
    );
    const evenSplit = weights.every((weight) => weight === 0);
    const weightTotal = evenSplit
      ? group.length
      : weights.reduce((sum, weight) => money(sum + weight), 0);
    let allocatedNet = 0;

    for (let i = 0; i < group.length; i++) {
      group[i].advanceTax = i === 0 ? headerAdvance : 0;
      group[i].totalAmount = i === 0 ? headerTotal : 0;
      const weight = evenSplit ? 1 : weights[i];
      const share =
        i === group.length - 1
          ? money(invoiceNet - allocatedNet)
          : money((invoiceNet * weight) / weightTotal);
      group[i].netAmount = share;
      allocatedNet = money(allocatedNet + share);
    }
  }

  return rows;
};

const buildProductSummary = async (filters, meta) => {
  const groups = await repo.findProductSummary(filters);
  if (!groups.length) {
    return {
      hasData: false,
      message: "No purchase data found for the selected filters.",
      meta,
      rows: [],
      totals: {
        carton: 0,
        totalBox: 0,
        grossAmount: 0,
        gst: 0,
        discount: 0,
        netAmount: 0,
        kg: 0,
        tons: 0,
        transactions: 0,
        productCount: 0,
        lineCount: 0,
        invoiceCount: 0,
      },
    };
  }

  const productOf = memoCard("ProductName", (d) => ({
    mastercode: d.mastercode || "",
    salesFlowRef: d.salesFlowRef || "",
    hsCode: d.HSCODE || d.mastercode || "",
    gram: d.GRAM || 0,
  }));
  const vendorOf = memoCard("VendorName", (d) => ({
    shortCode: d.ShortCode || "",
  }));
  const storeOf = memoCard("StoreName");
  const locationOf = memoCard("LocationName");

  const rows = groups.map((group, index) => {
    const product = productOf(group.productDoc);
    const vendorDoc = vendorOf(group.vendorDoc);
    const storeDoc = storeOf(group.storeDoc);
    const locationDoc = locationOf(group.locationDoc);
    const kg = money((money(group.totalBox) * money(product?.gram)) / 1000);

    return {
      index: index + 1,
      productId: idOf(group.productId),
      product,
      productCode: product?.code || "",
      productName: product?.name || "",
      hsCode: product?.hsCode || "",
      vendorId: idOf(group.vendorId),
      vendor: vendorDoc,
      vendorCode: vendorDoc?.code || "",
      vendorName: vendorDoc?.name || "",
      storeId: idOf(group.storeId),
      store: storeDoc,
      storeCode: storeDoc?.code || "",
      storeName: storeDoc?.name || "",
      locationId: idOf(group.locationId),
      location: locationDoc,
      locationCode: locationDoc?.code || "",
      locationName: locationDoc?.name || "",
      carton: money(group.carton),
      box: money(group.box),
      unit: money(group.unit),
      totalBox: money(group.totalBox),
      bonus: 0,
      kg,
      tons: money(kg / 1000),
      grossAmount: money(group.grossAmount),
      gst: money(group.gst),
      discount: money(group.discount),
      advanceTax: money(group.advanceTax),
      netAmount: money(group.netAmount),
      inclGstAmnt: money(group.inclGstAmnt),
      valueAfterDiscount: money(group.valueAfterDiscount),
      valueWithGst: money(group.valueWithGst),
      netAmountWithAdvanceTax: money(group.netAmountWithAdvanceTax),
      transactions: group.transactions || 0,
    };
  });

  return {
    hasData: true,
    meta,
    rows,
    totals: {
      carton: sumMoney(rows, "carton"),
      totalBox: sumMoney(rows, "totalBox"),
      grossAmount: sumMoney(rows, "grossAmount"),
      gst: sumMoney(rows, "gst"),
      discount: sumMoney(rows, "discount"),
      advanceTax: sumMoney(rows, "advanceTax"),
      netAmount: sumMoney(rows, "netAmount"),
      kg: sumMoney(rows, "kg"),
      tons: sumMoney(rows, "tons"),
      transactions: rows.reduce((total, row) => total + (row.transactions || 0), 0),
      productCount: rows.length,
      lineCount: rows.length,
      invoiceCount: rows.reduce((total, row) => total + (row.transactions || 0), 0),
    },
  };
};

export const purchaseReportService = async (body = {}) => {
  const { startDate, endDate } = body;
  if (!startDate || !endDate) {
    throw httpError("startDate and endDate are required");
  }
  const filters = {
    startDate,
    endDate,
    vendor: cleanFilter(body.vendor),
    store: cleanFilter(body.store),
    location: cleanFilter(body.location),
    postStatus: toBool(body.postStatus),
    type: cleanFilter(body.type),
  };
  const summary = body.summary || "detail";

  const meta = {
    companyName: "Pearl Dynamic",
    reportTitle: labels.purchaseReport,
    generatedAt: new Date().toISOString(),
    startDate,
    endDate,
    vendor: filters.vendor || "all",
    store: filters.store || "all",
    location: filters.location || "all",
    postStatus: filters.postStatus ?? "all",
    type: filters.type || "all",
    summary,
    groupedBy: summary === "productSummary" ? "product" : "line",
  };

  if (summary === "productSummary") {
    return buildProductSummary(filters, meta);
  }

  // pagination is opt-in: no `limit` => all rows (same behaviour as before)
  const limit = Math.min(Number.parseInt(body.limit, 10) || 0, MAX_LIMIT);
  const page = Math.max(Number.parseInt(body.page, 10) || 1, 1);
  const skip = limit ? (page - 1) * limit : 0;

  // lines + totals run in parallel; totals are computed by MongoDB over the
  // whole filter (not just the current page)
  const [lines, dbTotals] = await Promise.all([
    repo.findPurchaseLines(filters, { skip, limit }),
    repo.getPurchaseTotals(filters),
  ]);

  const totals = { ...dbTotals };

  // nothing matched -> clear empty response instead of a half-filled report
  if (!totals.lineCount) {
    return {
      hasData: false,
      message: "No purchase data found for the selected filters.",
      meta,
      rows: [],
      totals,
    };
  }

  const productOf = memoCard("ProductName", (d) => ({
    mastercode: d.mastercode || "",
    salesFlowRef: d.salesFlowRef || "",
  }));
  const vendorOf = memoCard("VendorName", (d) => ({
    shortCode: d.ShortCode || "",
  }));
  const storeOf = memoCard("StoreName");
  const locationOf = memoCard("LocationName");

  const rows = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const product = productOf(line.productDoc);
    const vendorDoc = vendorOf(line.vendorDoc);
    const storeDoc = storeOf(line.storeDoc);
    const locationDoc = locationOf(line.locationDoc);

    rows[i] = {
      index: skip + i + 1,
      invoiceId: line.invoiceId || null,
      invoice: line.invoice || "",
      date: line.date || "",
      salesFlowRef: line.salesFlowRef || "",
      postStatus: Boolean(line.postStatus),
      type: line.type || "",
      rcNumber: line.rcNumber || "",
      invoiceRef: line.invoiceRef || "",
      advanceTax: money(line.advanceTax),
      invoiceDiscount: money(line.invoiceDiscount),
      invoiceGST: money(line.invoiceGST),
      totalAmount: money(line.totalAmount),
      productId: idOf(line.productId),
      product,
      productCode: product?.code || "",
      productName: product?.name || "",
      vendorId: idOf(line.vendorId),
      vendor: vendorDoc,
      vendorCode: vendorDoc?.code || "",
      vendorName: vendorDoc?.name || "",
      storeId: idOf(line.storeId),
      store: storeDoc,
      storeCode: storeDoc?.code || "",
      storeName: storeDoc?.name || "",
      locationId: idOf(line.locationId),
      location: locationDoc,
      locationCode: locationDoc?.code || "",
      locationName: locationDoc?.name || "",
      box: money(line.box),
      carton: money(line.carton),
      unit: money(line.unit),
      totalBox: money(line.totalBox),
      gst: money(line.gst),
      discount: money(line.discount),
      grossAmount: money(line.grossAmount),
      netAmount: money(line.netAmount),
      inclGstAmnt: money(line.inclGstAmnt),
      perBoxAmount: money(line.perBoxAmount),
      valueAfterDiscount: money(line.valueAfterDiscount),
      valueWithGst: money(line.valueWithGst),
      netAmountWithAdvanceTax: money(line.netAmountWithAdvanceTax),
    };
  }

  applyInvoiceHeaderTax(rows);
  // Full result set: keep totals aligned with allocated row values.
  // Paginated pages may miss sibling lines of an invoice, so keep Mongo totals.
  if (!limit) {
    totals.gst = sumMoney(rows, "gst");
    totals.discount = sumMoney(rows, "discount");
    totals.advanceTax = sumMoney(rows, "advanceTax");
    totals.netAmount = sumMoney(rows, "netAmount");
    totals.totalAmount = sumMoney(rows, "totalAmount");
  }

  return {
    hasData: true,
    meta,
    rows,
    totals,
    pagination: limit
      ? {
        page,
        limit,
        totalLines: totals.lineCount,
        totalPages: Math.ceil(totals.lineCount / limit),
      }
      : undefined,
  };
};