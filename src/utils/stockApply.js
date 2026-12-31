import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { idOf } from "./objectId.js";
import {
  addStock,
  reduceStock,
} from "./stockEngine.js";
import {
  calcTotalBoxes,
  hasValidPacking,
  productRate,
} from "./stock.js";

const productIdOf = (row, product) =>
  idOf(product) ||
  idOf(row?.productId) ||
  idOf(row?.product) ||
  idOf(row?.Product);

/**
 * Build engine entries from invoice/RC lines.
 * amountResolver(row, product, totalBoxes) → line value for IN (or OUT override).
 */
export const buildStockEntries = (
  rows,
  productMap,
  { Store, Location },
  { amountResolver, productIdFromRow } = {},
) => {
  const entries = [];
  const list = Array.isArray(rows) ? rows : [];

  for (const row of list) {
    const pid = productIdFromRow
      ? productIdFromRow(row)
      : productIdOf(row, null);
    const product = productMap.get(String(pid));
    if (!product) {
      throw new AppError(
        HTTP_STATUS.NOT_FOUND,
        `${labels.rcProductNotFound}: ${pid}`,
      );
    }
    if (!hasValidPacking(product)) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.rcProductPackingInvalid}: ${product.ProductName}`,
      );
    }

    const { totalBoxes } = calcTotalBoxes(row, product);
    if (totalBoxes <= 0) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `Invalid quantity for product ${product.ProductName}`,
      );
    }

    const rate = productRate(product);
    const amount =
      typeof amountResolver === "function"
        ? moneySafe(amountResolver(row, product, totalBoxes, rate))
        : totalBoxes * rate;

    entries.push({
      ProductName: idOf(product),
      Product: product._id,
      Store,
      Location,
      quantity: totalBoxes,
      amount,
      avgRate: rate,
      productLabel: product.ProductName,
    });
  }

  return entries;
};

const moneySafe = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** Stock IN for product lines (Purchase / RC / Opening / Sales Return / Transfer In). */
export const addStockForLines = async (
  rows,
  productMap,
  storeLocation,
  options = {},
) => {
  const entries = buildStockEntries(rows, productMap, storeLocation, options);
  if (!entries.length) return { ok: true, updated: 0 };
  return addStock(entries, { session: options.session });
};

/**
 * Stock OUT for product lines (Sale / DC / Purchase Return / Transfer Out).
 * amountResolver optional — engine uses qty * AvgRate when amount omitted.
 */
export const reduceStockForLines = async (
  rows,
  productMap,
  storeLocation,
  options = {},
) => {
  const entries = buildStockEntries(rows, productMap, storeLocation, {
    ...options,
    amountResolver:
      options.amountResolver ||
      ((_row, _product, _boxes) => undefined),
  }).map((entry) => {
    // omit amount so reduceStock uses current AvgRate
    if (options.useCurrentAvgRate !== false && options.amountResolver == null) {
      const { amount: _a, avgRate: _r, ...rest } = entry;
      return rest;
    }
    return entry;
  });

  if (!entries.length) return { ok: true, updated: 0 };
  return reduceStock(entries, { session: options.session });
};
