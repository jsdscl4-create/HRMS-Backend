import { salesDumpWithCostRatesTtlMs } from "../../../../constants/SalesDumpWithCost.constants.js";
import { asNum } from "../../../../utils/number.js";
import { oidList } from "../../../../utils/reportLookups.js";
import {
  buildProductMaps,
  openingLineGrossValue,
} from "../../../administrative/costing/costing.helpers.js";
import { OpeningInventory } from "../../../setups/openings/openingInventory/openingInventory.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { PurchaseInvoice } from "../../../transactions/purchaseInovice/purchaseInvoice.model.js";
import { num } from "../salesDump/salesDump.repository.js";

const text = (value) => String(value ?? "").trim();

const keyOf = (product, store) => `${text(product)}_${text(store)}`;

const addTo = (map, key, qty, value) => {
  const entry = map.get(key) || { qty: 0, value: 0 };
  entry.qty += qty;
  entry.value += value;
  map.set(key, entry);
};

const rateOf = (entry) => (entry && entry.qty > 0 ? entry.value / entry.qty : 0);

/** The financial year that contains the end date (string compare, no Date objects). */
const findFinancialYear = (endDate) =>
  OpeningInventory.collection.findOne(
    { DateStart: { $lte: endDate }, DateEnd: { $gte: endDate } },
    {
      sort: { DateStart: -1 },
      projection: { DateStart: 1, DateEnd: 1, "InvoetoryData": 1 },
    },
  );

/** Posted purchases from the year start up to the report END date, summed per product + store. */
const purchaseTotals = (financialYear, endDate, storeValues) =>
  PurchaseInvoice.collection
    .aggregate(
      [
        {
          $match: {
            PostStatus: true,
            PurchaseInvoiceDate: {
              $gte: financialYear.DateStart,
              $lte: endDate,
            },
            ...(storeValues.length ? { Store: { $in: storeValues } } : {}),
          },
        },
        { $unwind: "$PurchaseData" },
        {
          $group: {
            _id: { p: "$PurchaseData.product", s: "$Store" },
            value: { $sum: num("$PurchaseData.GrossAmount") },
            qty: { $sum: num("$PurchaseData.totalBox") },
          },
        },
      ],
      { allowDiskUse: true },
    )
    .toArray();

const buildTable = async (endDate, storeIds) => {
  const financialYear = await findFinancialYear(endDate);
  if (!financialYear) return { available: false, financialYear: null };

  const wanted = new Set(storeIds.map(text));
  const byKey = new Map();
  const byProduct = new Map();

  // Same as Costing Option A: openingValue = boxes × TPPurchase (fallback OpeningRate / legacy).
  const { tpMap } = await buildProductMaps(Sku);
  for (const line of financialYear.InvoetoryData || []) {
    const store = text(line.Store);
    if (wanted.size && !wanted.has(store)) continue;
    const qty = asNum(line.opneingQty);
    const value = openingLineGrossValue(line, tpMap);
    addTo(byKey, keyOf(line.product, store), qty, value);
    addTo(byProduct, text(line.product), qty, value);
  }

  const purchases = await purchaseTotals(
    financialYear,
    endDate,
    oidList([...wanted]),
  );
  for (const row of purchases) {
    const qty = asNum(row.qty);
    const value = asNum(row.value);
    addTo(byKey, keyOf(row._id?.p, row._id?.s), qty, value);
    addTo(byProduct, text(row._id?.p), qty, value);
  }

  return {
    available: true,
    financialYear: {
      dateStart: financialYear.DateStart,
      dateEnd: financialYear.DateEnd,
    },
    byKey,
    byProduct,
    tpMap,
  };
};

const cache = new Map();

const cacheKey = (endDate, storeIds) =>
  `${endDate}|${[...new Set(storeIds.map(text))].sort().join(",")}`;

/**
 * Average-rate table for one request. Never throws for a missing financial
 * year: the report still opens, with cost 0 and `available: false`.
 * Concurrent identical requests share one build.
 */
export const getAverageRates = async ({ endDate, storeIds }) => {
  const key = cacheKey(endDate, storeIds);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < salesDumpWithCostRatesTtlMs) {
    return hit.table;
  }

  const table = buildTable(endDate, storeIds)
    .then((built) => ({
      available: built.available,
      financialYear: built.financialYear,
      /**
       * 1) this product in this store, 2) the product's weighted rate across
       * the selected stores, 3) zero.
       */
      rate(product, store) {
        if (!built.available) return 0;
        const own = rateOf(built.byKey.get(keyOf(product, store)));
        if (own > 0) return own;
        const productRate = rateOf(built.byProduct.get(text(product)));
        if (productRate > 0) return productRate;
        return Number(built.tpMap?.[text(product)]) || 0;
      },
    }))
    .catch((error) => {
      cache.delete(key);
      throw error;
    });

  cache.set(key, { at: Date.now(), table });
  for (const [oldKey, entry] of cache) {
    if (Date.now() - entry.at >= salesDumpWithCostRatesTtlMs) {
      cache.delete(oldKey);
    }
  }
  return table;
};
