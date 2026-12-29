const text = (status) => String(status || "").trim();

const isPartial = (status) => {
  const value = text(status);
  return value === "Partial Delivered" || value === "Partially Delivered";
};

/**
 * Accepted → Process | Cancelled.
 * Process → Cancelled (Order Management) or Off.
 * Partial Delivered → Off.
 */
export const canUpdateSaleOrderStatus = (current, next) => {
  const from = text(current);
  const to = text(next);
  if (from === "Accepted" && (to === "Process" || to === "Cancelled")) {
    return true;
  }
  if (from === "Process" && (to === "Cancelled" || to === "Off")) {
    return true;
  }
  if (isPartial(from) && to === "Off") {
    return true;
  }
  return false;
};
