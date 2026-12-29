/**
 * Port of JS-ERP DocumentQtyReportControllar order qty + money math.
 * Status: case-insensitive PostStatus match (unlike DC's Delivered/Invoiced/Cancel rules).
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

export const measureOrderLine = (line, product) => {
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
  const rate = num(line?.Rate || line?.PerBoxValueGrs || product?.TPSale);
  const hasGross = line?.GrossAmount != null || line?.Amount != null;
  const gross = hasGross ? num(line?.GrossAmount ?? line?.Amount) : rate * totalBox;
  const discount =
    num(line?.discount) + num(line?.specialdiscount) + num(line?.SpecialTO);
  const hasNet = line?.netAmount != null || line?.netAmunt != null;
  const net = hasNet ? num(line?.netAmount ?? line?.netAmunt) : gross - discount;
  return { carton, totalBox, delivered, remaining, rate, gross, discount, net };
};

/**
 * Mongo match for order PostStatus.
 * Delivered/Deliverd treated as aliases (old FE statusMatches).
 */
export const orderStatusMatch = (status) => {
  const wanted = String(status || "All").trim();
  if (!wanted || wanted.toLowerCase() === "all") return {};

  const lower = wanted.toLowerCase();
  if (lower === "deliverd" || lower === "delivered") {
    return { PostStatus: { $in: ["Deliverd", "Delivered", "deliverd", "delivered"] } };
  }
  if (
    lower === "partial delivered" ||
    lower === "partially delivered" ||
    lower === "partialdeliverd" ||
    lower === "partiallydeliverd"
  ) {
    return {
      PostStatus: {
        $in: [
          "Partial Delivered",
          "Partially Delivered",
          "partial delivered",
          "partially delivered",
        ],
      },
    };
  }
  if (lower === "false" || lower === "unpost" || lower === "unposted") {
    return {
      PostStatus: {
        $in: ["False", "false", "UnPost", "Unpost", "UnPosted", "Unposted"],
      },
    };
  }
  if (lower === "cancel" || lower === "cancelled" || lower === "canceled") {
    return {
      PostStatus: {
        $in: ["Cancel", "Cancelled", "Canceled", "cancel", "cancelled", "canceled"],
      },
    };
  }

  const escaped = wanted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return { PostStatus: { $regex: `^${escaped}$`, $options: "i" } };
};

export const emptyTotals = () => ({
  carton: 0,
  totalBox: 0,
  delivered: 0,
  remaining: 0,
  gross: 0,
  discount: 0,
  net: 0,
});

export const addMeasure = (bucket, measure) => {
  bucket.carton += measure.carton;
  bucket.totalBox += measure.totalBox;
  bucket.delivered += measure.delivered;
  bucket.remaining += measure.remaining;
  bucket.gross += measure.gross;
  bucket.discount += measure.discount;
  bucket.net += measure.net;
};

export const buildOrderRows = (docs, view, productIds, lookups) => {
  const selectedProducts = new Set((productIds || []).map(String));
  const applyProductFilter = view !== "Summary" && selectedProducts.size > 0;
  const productGroups = new Map();
  const rows = [];

  for (const doc of docs) {
    const distributor = lookups.distributors.get(String(doc.Distrbutor || ""));
    const header = {
      date: toDay(doc.OrderDate),
      code: doc.OrderCode || "",
      distributor: distributor?.DistrbutorName || "",
      city: lookups.cities.get(String(distributor?.City || "")) || "",
      store: lookups.stores.get(String(doc.Store || "")) || "",
      status: doc.PostStatus || "",
    };
    const lines = Array.isArray(doc.OrderData) ? doc.OrderData : [];

    if (view === "Summary") {
      const totals = emptyTotals();
      for (const line of lines) {
        addMeasure(
          totals,
          measureOrderLine(
            line,
            lookups.products.get(String(line?.product || "")),
          ),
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
        rows.push({
          ...header,
          ...measureOrderLine(line, product),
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
      addMeasure(group, measureOrderLine(line, product));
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
    totals.gross += num(row.gross);
    totals.discount += num(row.discount);
    totals.net += num(row.net);
  }
  return totals;
};
