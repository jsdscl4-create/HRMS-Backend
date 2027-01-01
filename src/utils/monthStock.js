import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { addDays, toKarachiYmd } from "./date.js";

const qtyNumber = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** Document date → that month's first and last calendar day, Asia/Karachi. */
export const monthRangeFromDate = (value) => {
  const day = toKarachiYmd(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.deliveryChallanDateInvalid);
  }
  const startDate = `${day.slice(0, 7)}-01`;
  const [year, month] = day.split("-").map(Number);
  const nextMonth =
    month === 12
      ? `${year + 1}-01-01`
      : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  return { startDate, endDate: addDays(nextMonth, -1) };
};

/** PCL stores follow Distributor Stock Flow; other stores follow Stock Flow. */
export const isPclStore = (store) =>
  store?.StockWithoutTax === true ||
  store?.StockWithoutTax === "true" ||
  store?.StockWithoutTax === 1;

/**
 * Same rule as Sales Invoice post:
 * month remaining and TotalProduct qty must both cover required boxes.
 */
const mapQty = (map, productId) => {
  const raw = String(productId || "");
  if (map.has(raw)) return qtyNumber(map.get(raw));
  const lower = raw.toLowerCase();
  if (lower !== raw && map.has(lower)) return qtyNumber(map.get(lower));
  return 0;
};

export const monthStockShortfalls = ({
  grouped = [],
  remainingByProduct = new Map(),
  totalQtyByProduct = new Map(),
} = {}) => {
  const details = [];
  for (const item of grouped) {
    const productId = String(item.productId || "");
    const required = qtyNumber(item.required);
    const monthRemaining = mapQty(remainingByProduct, productId);
    const totalProductQty = mapQty(totalQtyByProduct, productId);
    if (monthRemaining >= required && totalProductQty >= required) continue;
    details.push({
      productId,
      productName: item.productName || productId,
      required,
      monthRemaining,
      totalProductQty,
    });
  }
  return details;
};
