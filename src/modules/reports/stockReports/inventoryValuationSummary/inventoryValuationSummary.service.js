import { AppError } from "../../../../errors/AppError.js";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { asNum, round2 } from "../../../../utils/number.js";
import { computeInventoryValuationSummary } from "./inventoryValuationSummary.algorithm.js";
import { inventoryValuationSummaryRepository as repo } from "./inventoryValuationSummary.repository.js";

const money = (value) => round2(asNum(value));

/**
 * Inventory Valuation Summary — as-of Post+Fresh weighted average per product.
 * Movement dump from JS-ERP GetDataByDate; closing math on this server (slim response).
 */
export const inventoryValuationSummaryService = async (filters = {}) => {
  const t0 = Date.now();
  const {
    asOfDate,
    storeId,
    storeIds,
    status = "Post",
    damage = "Fresh",
  } = filters;
  const scopedStoreId =
    storeId ||
    (Array.isArray(storeIds) && storeIds.length ? storeIds.join(",") : "");

  if (!asOfDate) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.inventoryValuationAsOfRequired,
    );
  }

  const openingYear = await repo.findOpeningYear(asOfDate);
  if (!openingYear) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.inventoryValuationNoOpeningYear.replace("{date}", asOfDate),
    );
  }

  let dump;
  try {
    dump = await repo.fetchStockDump({
      asOfDate,
      storeId: scopedStoreId,
      status,
      damage,
    });
  } catch (err) {
    console.error("[InventoryValuationSummary] GetDataByDate", err?.message);
    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      labels.inventoryValuationDumpFailed,
    );
  }

  const computed = computeInventoryValuationSummary(dump, {
    asOfDate,
    storeId,
  });

  const productIds = computed.map((row) => row.productId);
  const [products, store] = await Promise.all([
    repo.findProductsByIds(productIds),
    storeId ? repo.findStoreById(storeId) : Promise.resolve(null),
  ]);

  const productById = new Map(
    products.map((p) => [String(p._id), p]),
  );
  const storeName = store?.StoreName || (storeId ? String(storeId) : "All");
  const storeLabel = storeId ? storeName : "All";

  const rows = computed
    .map((row) => {
      const product = productById.get(String(row.productId));
      return {
        productId: row.productId,
        productName: product?.ProductName || "Unknown",
        salesFlowRef: product?.salesFlowRef || "",
        storeId: storeId || "All",
        storeName: storeLabel,
        balanceQty: row.balanceQty,
        balanceCost: row.balanceCost,
        avgCost: row.avgCost,
      };
    })
    .sort((a, b) =>
      String(a.productName).localeCompare(String(b.productName), undefined, {
        sensitivity: "base",
      }),
    )
    .map((row, index) => ({ ...row, index: index + 1 }));

  // Old popup sums finiteQty values directly (no per-row round2).
  let totalBalanceQty = 0;
  let totalBalanceCost = 0;
  for (const row of rows) {
    totalBalanceQty += Number(row.balanceQty) || 0;
    totalBalanceCost += Number(row.balanceCost) || 0;
  }

  return {
    rows,
    totals: {
      totalBalanceQty,
      totalBalanceCost,
      totalProducts: rows.length,
      count: rows.length,
      balanceQty: totalBalanceQty,
      balanceCost: totalBalanceCost,
      weightedAvgCost:
        totalBalanceQty > 0 ? totalBalanceCost / totalBalanceQty : 0,
    },
    meta: {
      ms: Date.now() - t0,
      asOfDate,
      storeId: storeId || "",
      storeName: storeLabel,
      status,
      damage,
      dumpCount: dump.length,
    },
  };
};

/** Bulk write avgCost onto TotalProduct rows for product+store. */
export const inventoryValuationUpdateRatesService = async ({
  storeId,
  items = [],
} = {}) => {
  if (!Array.isArray(items) || !items.length) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.inventoryValuationNoItems);
  }

  let updated = 0;
  let skipped = 0;
  const errors = [];

  for (const item of items) {
    const productId = String(item.productId || "").trim();
    const rowStoreId = String(item.storeId || storeId || "").trim();
    const avgCost = money(item.avgCost);
    if (!productId || !rowStoreId || rowStoreId === "All") {
      skipped += 1;
      continue;
    }
    try {
      const record = await repo.findTotalProduct(productId, rowStoreId);
      if (!record?._id) {
        skipped += 1;
        continue;
      }
      const qty = asNum(record.TotalQuantity);
      const amount = qty > 0 ? money(qty * avgCost) : 0;
      await repo.updateTotalProductRate(record._id, {
        AvgRate: avgCost,
        Amount: amount,
      });
      updated += 1;
    } catch (err) {
      errors.push({ productId, message: err?.message || "update failed" });
    }
  }

  return { updated, skipped, errors };
};
