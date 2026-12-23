import { productIdFromRow } from "./objectId.js";

export const SALE_ORDER_PARTIAL_DELIVERED = "Partial Delivered";

/** Orders that can still appear on DC while any line remaining exists. */
export const OPEN_SALE_ORDER_STATUSES = [
  "Accepted",
  "Process",
  SALE_ORDER_PARTIAL_DELIVERED,
  "Delivered",
];

export const orderLineQty = (row) => {
  const total = Number(row?.totalBox);
  if (Number.isFinite(total) && total > 0) return total;
  const box = Number(row?.BOX);
  if (Number.isFinite(box) && box > 0) return box;
  return (Number(row?.carton) || 0) + (Number(row?.box) || 0);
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

/**
 * Sale order stays open until every line is fully DC'd.
 * Partial qty → Partial Delivered; nothing delivered → Accepted.
 */
export const resolveSaleOrderDeliveryStatus = (order, deliveredMap) => {
  let anyRemaining = false;
  let anyDelivered = false;

  for (const row of order?.OrderData || []) {
    const remaining = remainingForOrderLine(
      order?.OrderCode,
      row,
      deliveredMap,
    );
    const productId = productIdFromRow(row);
    const delivered = deliveredMap.get(`${order?.OrderCode}:${productId}`) || 0;
    if (remaining > 0) anyRemaining = true;
    if (delivered > 0) anyDelivered = true;
  }

  if (anyDelivered && !anyRemaining) return "Delivered";
  if (anyDelivered && anyRemaining) return SALE_ORDER_PARTIAL_DELIVERED;
  return "Accepted";
};
