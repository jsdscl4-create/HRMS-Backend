/**
 * Port of JS-ERP DocumentQtyReportControllar DC qty math + status rules.
 * Handles legacy PostStatus (Deliverd / False) and new enums (Delivered / Pending / Cancelled).
 */

import { resolveVoucherAmount } from "../../../../utils/voucherAmount.js";

export const num = (value) => resolveVoucherAmount(value);

export const toDay = (value) => {
  if (!value) return "";
  const text = String(value);
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : text;
};

export const nextDay = (day) => {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

export const splitIds = (value) => {
  if (Array.isArray(value)) {
    return value.map(String).map((s) => s.trim()).filter(Boolean);
  }
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

export const measureLine = (line, product) => {
  const boxesPerCarton = num(product?.BoxinCarton);
  const loose = num(line?.box ?? line?.Box);
  const carton = num(line?.carton ?? line?.Carton);
  const storedTotal = line?.totalBox ?? line?.TotalBox;
  let totalBox =
    storedTotal != null && storedTotal !== "" ? num(storedTotal) : 0;
  if (!totalBox) {
    totalBox =
      boxesPerCarton > 0 ? carton * boxesPerCarton + loose : loose || carton;
  }
  const delivered = num(line?.DeliveredBox ?? line?.Deliver);
  const remaining =
    line?.ReamingBox != null && line?.ReamingBox !== ""
      ? num(line.ReamingBox)
      : Math.max(totalBox - delivered, 0);
  return { carton, totalBox, delivered, remaining };
};

/** Display category — empty means drop the doc (same as old buildRows). */
export const dcCategory = (doc) => {
  const status = String(doc?.PostStatus || "").trim().toLowerCase();
  const invoice = doc?.Invoice;
  const hasInvoice = invoice != null && String(invoice).trim() !== "";
  if (
    status === "false" ||
    status === "cancel" ||
    status === "canceled" ||
    status === "cancelled" ||
    status === "pending"
  ) {
    return status === "pending" ? "Pending" : "Cancel";
  }
  if (status === "invoiced" || hasInvoice) return "Invoiced";
  if (status === "deliverd" || status === "delivered") return "Delivered";
  return "";
};

const CANCEL_STATUSES = [
  "False",
  "Cancel",
  "Canceled",
  "Cancelled",
  "Pending",
];

/**
 * Mongo match for DC PostStatus / Invoice.
 * Keys: all | cancel | invoiced | deliveredinvoiced | both | Delivered (default).
 */
export const dcStatusMatch = (status) => {
  const wanted = String(status || "Delivered").trim().toLowerCase();
  if (wanted === "all") {
    return {
      $or: [
        {
          PostStatus: {
            $in: [
              "Deliverd",
              "Delivered",
              "Invoiced",
              "False",
              "Cancel",
              "Canceled",
              "Cancelled",
              "Pending",
            ],
          },
        },
        { Invoice: { $nin: [null, ""] } },
      ],
    };
  }
  if (wanted === "cancel") {
    return { PostStatus: { $in: CANCEL_STATUSES } };
  }
  if (wanted === "invoiced") {
    return {
      $or: [
        { PostStatus: { $regex: "^invoiced$", $options: "i" } },
        {
          PostStatus: { $nin: CANCEL_STATUSES },
          Invoice: { $nin: [null, ""] },
        },
      ],
    };
  }
  if (wanted === "deliveredinvoiced" || wanted === "both") {
    return {
      $or: [
        { PostStatus: { $in: ["Deliverd", "Delivered", "Invoiced"] } },
        {
          PostStatus: { $nin: CANCEL_STATUSES },
          Invoice: { $nin: [null, ""] },
        },
      ],
    };
  }
  // Default Delivered — match old FE popup (PostStatus only; ignore Invoice)
  return {
    PostStatus: { $in: ["Deliverd", "Delivered"] },
  };
};

export const emptyTotals = () => ({
  carton: 0,
  totalBox: 0,
  delivered: 0,
  remaining: 0,
});

export const addMeasure = (bucket, measure) => {
  bucket.carton += measure.carton;
  bucket.totalBox += measure.totalBox;
  bucket.delivered += measure.delivered;
  bucket.remaining += measure.remaining;
};

export const buildDcRows = (docs, view, productIds, lookups) => {
  const selectedProducts = new Set(productIds.map(String));
  const applyProductFilter = view !== "Summary" && selectedProducts.size > 0;
  const productGroups = new Map();
  const rows = [];

  for (const doc of docs) {
    const distributor = lookups.distributors.get(String(doc.Distrbutor || ""));
    const header = {
      date: toDay(doc.DCDate),
      code: doc.DCCode || "",
      distributor: distributor?.DistrbutorName || "",
      city: lookups.cities.get(String(distributor?.City || "")) || "",
      store: lookups.stores.get(String(doc.Store || "")) || "",
      bilty: doc.BiltyNumber || "",
      status: dcCategory(doc),
    };
    // Old buildRows drops DCs with unknown status category
    if (!header.status) continue;

    const lines = Array.isArray(doc.DCData) ? doc.DCData : [];

    if (view === "Summary") {
      const totals = emptyTotals();
      for (const line of lines) {
        addMeasure(
          totals,
          measureLine(line, lookups.products.get(String(line?.product || ""))),
        );
      }
      rows.push({ ...header, ...totals });
      continue;
    }

    const matched = lines.filter(
      (line) =>
        !applyProductFilter ||
        selectedProducts.has(String(line?.product || "")),
    );
    if (matched.length === 0) continue;

    if (view === "Detail") {
      for (const line of matched) {
        const product = lookups.products.get(String(line?.product || ""));
        const productName =
          product?.ProductName ||
          line?.productName ||
          line?.ProductName ||
          "Unknown Product";
        const sku =
          product?.salesFlowRef ||
          line?.salesFlowRef ||
          line?.sku ||
          "";
        rows.push({
          ...header,
          ...measureLine(line, product),
          orderCode: line?.Order || line?.OrderCode || "",
          sku,
          product: productName,
        });
      }
      continue;
    }

    // ProductSummary
    for (const line of matched) {
      const productId = String(line?.product || "");
      const product = lookups.products.get(productId);
      if (!productGroups.has(productId)) {
        productGroups.set(productId, {
          sku:
            product?.salesFlowRef ||
            line?.salesFlowRef ||
            line?.sku ||
            "",
          product:
            product?.ProductName ||
            line?.productName ||
            line?.ProductName ||
            "Unknown Product",
          ...emptyTotals(),
          documents: new Set(),
        });
      }
      const group = productGroups.get(productId);
      addMeasure(group, measureLine(line, product));
      group.documents.add(String(doc._id || header.code));
    }
  }

  if (view === "ProductSummary") {
    return [...productGroups.values()]
      .map((group) => ({ ...group, documents: group.documents.size }))
      .sort((a, b) => String(a.product).localeCompare(String(b.product)));
  }

  return rows.sort(
    (a, b) =>
      String(b.date).localeCompare(String(a.date)) ||
      String(b.code).localeCompare(String(a.code)),
  );
};

export const sumRowTotals = (rows) => {
  const totals = emptyTotals();
  for (const row of rows) {
    totals.carton += num(row.carton);
    totals.totalBox += num(row.totalBox);
    totals.delivered += num(row.delivered);
    totals.remaining += num(row.remaining);
  }
  return totals;
};
