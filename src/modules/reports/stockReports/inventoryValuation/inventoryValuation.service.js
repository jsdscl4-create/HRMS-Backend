import { AppError } from "../../../../errors/AppError.js";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import {
  buildInventoryValuationRows,
  summarizeInventoryValuationRows,
} from "./inventoryValuation.algorithm.js";
import { inventoryValuationRepository as repo } from "./inventoryValuation.repository.js";

const idOf = (value) => String(value?._id ?? value ?? "").trim();

const beforeDateOf = (startDate) => {
  const d = new Date(String(startDate));
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
};

const collectIds = (dump, keys) => {
  const set = new Set();
  for (const row of dump) {
    for (const key of keys) {
      const id = idOf(row?.[key]);
      if (id) set.add(id);
    }
  }
  return [...set];
};

/**
 * Inventory Valuation — product cost ledger (Opening + movements).
 * Dump from JS-ERP GetDataByDateProduct; ledger math on this server.
 */
export const inventoryValuationService = async (filters = {}) => {
  const t0 = Date.now();
  const {
    startDate,
    endDate,
    productId,
    locationId = "",
    storeIds = [],
    userStoreIds = [],
    status = "Post",
    damage = "Fresh",
    productLabel = "",
    locationLabel = "",
    storeLabel = "",
  } = filters;

  if (!startDate || !endDate || !productId) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.inventoryValuationProductFiltersRequired,
    );
  }

  const beforeDate = beforeDateOf(startDate);
  const selectedStores = storeIds.length ? storeIds : userStoreIds;
  const userStores = userStoreIds.length ? userStoreIds : selectedStores;

  let dump;
  try {
    const dumpStarted = Date.now();
    dump = await repo.fetchProductDump({
      startDate,
      endDate,
      productId,
      locationId,
      storeIds: selectedStores,
      status,
      damage,
    });
    console.log(
      `[InventoryValuation] dump ${dump.length} rows in ${Date.now() - dumpStarted}ms`,
    );
  } catch (err) {
    console.error("[InventoryValuation] GetDataByDateProduct", err?.message);
    const timedOut = /timed out/i.test(String(err?.message || ""));
    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      timedOut
        ? err.message
        : labels.inventoryValuationDumpFailed,
    );
  }

  const [product, location] = await Promise.all([
    repo.findProductById(productId),
    locationId ? repo.findLocationById(locationId) : Promise.resolve(null),
  ]);

  const storeIdSet = new Set([
    ...selectedStores.map(String),
    ...collectIds(dump, ["Store", "StoreFrom", "StoreTo"]),
  ]);
  const locationIdSet = new Set([
    ...(locationId ? [String(locationId)] : []),
    ...collectIds(dump, ["Location", "LocationFrom", "LocationTo"]),
  ]);
  const clientIds = collectIds(dump, ["Client"]);

  const [stores, locations, clients] = await Promise.all([
    repo.findStoresByIds([...storeIdSet]),
    repo.findLocationsByIds([...locationIdSet]),
    repo.findClientsByIds(clientIds),
  ]);

  const storeNameById = new Map(
    stores.map((s) => [String(s._id), s.StoreName || ""]),
  );
  const locationNameById = new Map(
    locations.map((l) => [String(l._id), l.LocationName || ""]),
  );
  const clientNameById = new Map();
  for (const c of clients.customers || []) {
    clientNameById.set(
      String(c._id),
      c.CutomerName || c.CustomerName || "",
    );
  }
  for (const d of clients.distributors || []) {
    clientNameById.set(
      String(d._id),
      d.DistrbutorName || d.DistributorName || "",
    );
  }

  const resolvedProductLabel =
    productLabel ||
    product?.ProductName ||
    String(productId);

  const rows = buildInventoryValuationRows({
    data: dump,
    beforeDate,
    userStores,
    selectedStores,
    productId,
    productName: resolvedProductLabel,
    storeNameById,
    locationNameById,
    clientNameById,
  });

  const summary = summarizeInventoryValuationRows(rows);

  const storeNames = selectedStores
    .map((id) => storeNameById.get(String(id)))
    .filter(Boolean);

  return {
    meta: {
      startDate,
      endDate,
      beforeDate,
      productId: String(productId),
      productLabel: resolvedProductLabel,
      locationId: locationId || "",
      locationLabel:
        locationLabel || location?.LocationName || (locationId ? String(locationId) : "All"),
      storeIds: selectedStores,
      storeLabel:
        storeLabel ||
        (storeNames.length ? storeNames.join(", ") : "All"),
      status,
      damage,
      ms: Date.now() - t0,
      dumpCount: dump.length,
    },
    summary,
    rows,
    totals: summary,
  };
};
