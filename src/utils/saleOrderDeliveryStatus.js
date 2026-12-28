import { productIdFromRow } from "./objectId.js";

export const SALE_ORDER_PARTIAL_DELIVERED = "Partial Delivered";

/**
 * DC open-order list is quantity-based: Sale Order qty !== DC delivered qty.
 * These statuses are closed and never belong on that list.
 */
export const CLOSED_SALE_ORDER_STATUSES = [
  "Cancelled",
  "cancelled",
  "Reject",
  "Off",
  "off",
  "Received By Distributor",
];

/** DC dropdown: Process and Partial Delivered, including live spellings. */
export const OPEN_SALE_ORDER_STATUSES = [
  "Accepted",
  "Accept",
  "Process",
  SALE_ORDER_PARTIAL_DELIVERED,
  "Partially Delivered",
];

export const orderLineQty = (row) => {
  const total = Number(row?.totalBox);
  if (Number.isFinite(total) && total > 0) return total;
  const box = Number(row?.BOX);
  if (Number.isFinite(box) && box > 0) return box;
  return (Number(row?.carton) || 0) + (Number(row?.box) || 0);
};

export const orderLineCancelQty = (row) => {
  const cancel = Number(row?.CancelBox);
  return Number.isFinite(cancel) && cancel > 0 ? cancel : 0;
};

export const dcDeliveredQty = (row) => {
  const delivered = Number(row?.DeliveredBox);
  if (Number.isFinite(delivered) && delivered > 0) return delivered;
  return orderLineQty(row);
};

export const remainingForOrderLine = (orderCode, row, deliveredMap) => {
  const productId = productIdFromRow(row);
  const ordered = orderLineQty(row);
  const delivered = deliveredMap.get(`${orderCode}:${productId}`) || 0;
  return Math.max(0, ordered - delivered);
};

export const isClosedSaleOrderStatus = (status) =>
  CLOSED_SALE_ORDER_STATUSES.includes(String(status || "").trim());

export const isPartialSaleOrderStatus = (status) => {
  const value = String(status || "").trim();
  return (
    value === SALE_ORDER_PARTIAL_DELIVERED || value === "Partially Delivered"
  );
};

export const isDeliveredSaleOrderStatus = (status) => {
  const value = String(status || "").trim();
  return value === "Delivered" || value === "Deliverd";
};

export const saleOrderQtyMatchesDc = (order, deliveredMap) => {
  const rows = order?.OrderData || [];
  if (!rows.length) return false;
  return rows.every((row) => {
    const productId = productIdFromRow(row);
    const ordered = orderLineQty(row);
    const delivered = deliveredMap.get(`${order?.OrderCode}:${productId}`) || 0;
    return delivered === ordered;
  });
};

const saleOrderHasDcQty = (order, deliveredMap) =>
  (order?.OrderData || []).some((row) => {
    const productId = productIdFromRow(row);
    return (deliveredMap.get(`${order?.OrderCode}:${productId}`) || 0) > 0;
  });

const openSaleOrderStatus = (status) => {
  const value = String(status || "").trim();
  if (value === "Process" || value === "Accept" || value === "Accepted") {
    return value;
  }
  return "Process";
};

/**
 * After DC is Delivered:
 * Sale Order qty === DC qty → Delivered
 * otherwise Partial Delivered.
 * No DC qty yet → Process / Accepted stays as it is.
 */
export const resolveSaleOrderDeliveryStatus = (order, deliveredMap) => {
  if (saleOrderQtyMatchesDc(order, deliveredMap)) return "Delivered";
  if (saleOrderHasDcQty(order, deliveredMap)) return SALE_ORDER_PARTIAL_DELIVERED;
  return openSaleOrderStatus(order?.PostStatus);
};
