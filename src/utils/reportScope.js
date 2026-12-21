import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { isSuperAdminUser } from "./userAccess.js";

/** Impossible store id so an empty assignment never means "all stores". */
export const REPORT_SCOPE_NO_MATCH = "000000000000000000000000";

const STORE_KEYS = [
  "store",
  "storeId",
  "Store",
  "StoreId",
  "stores",
  "storeIds",
  "Stores",
];

const LOCATION_KEYS = [
  "location",
  "locationId",
  "Location",
  "LocationId",
  "locations",
  "locationIds",
];

const ALL_TOKENS = new Set(["", "all", "All", "ALL"]);

const idsOf = (values) =>
  (Array.isArray(values) ? values : [])
    .map((value) => String(value?._id ?? value ?? "").trim())
    .filter(Boolean);

const textOf = (value) => String(value ?? "").trim();

const isReportPath = (req) => {
  const path = String(req.originalUrl || req.url || "")
    .split("?")[0]
    .replace(/\/+$/, "");
  if (!path.startsWith("/api/reports")) return false;
  if (path.includes("/general-ledger")) return false;
  return true;
};

const collectIds = (value) => {
  if (value == null || value === "") return [];
  if (Array.isArray(value)) {
    return value.flatMap((item) => collectIds(item));
  }
  if (typeof value === "object") {
    return collectIds(value.value ?? value._id ?? value.id ?? "");
  }
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(
      (item) =>
        item && !ALL_TOKENS.has(item) && item !== REPORT_SCOPE_NO_MATCH,
    );
};

const readIds = (source, keys) => {
  if (!source || typeof source !== "object") return [];
  const ids = [];
  for (const key of keys) {
    if (source[key] == null || source[key] === "") continue;
    ids.push(...collectIds(source[key]));
  }
  return [...new Set(ids)];
};

const assignField = (target, key, value) => {
  if (!target || typeof target !== "object") return;
  try {
    target[key] = value;
  } catch {
    // Express 5 query objects can be read-only; body/filters still carry scope.
  }
};

const emptyStoreField = (value) =>
  value == null || value === "" || ALL_TOKENS.has(textOf(value));

const writeScope = (req, storeIds) => {
  const csv = storeIds.join(",");
  const single = storeIds.length === 1 ? storeIds[0] : "";
  const targets = [req.body, req.filters];
  for (const target of targets) {
    if (!target || typeof target !== "object") continue;
    assignField(target, "storeIds", storeIds);
    assignField(target, "stores", storeIds);
    if (single && emptyStoreField(target.store)) assignField(target, "store", single);
    if (single && emptyStoreField(target.storeId)) {
      assignField(target, "storeId", single);
    }
    if (single && emptyStoreField(target.Store)) assignField(target, "Store", single);
  }
  if (req.query && typeof req.query === "object") {
    const nextQuery = { ...req.query, storeIds: csv, stores: csv };
    if (emptyStoreField(nextQuery.store)) nextQuery.store = csv;
    if (emptyStoreField(nextQuery.Store)) nextQuery.Store = csv;
    Object.defineProperty(req, "query", {
      value: nextQuery,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  }
};

/**
 * Report Location/Store scope.
 * Super Admin / Admin: unchanged.
 * Everyone else: assigned user.Location / user.Store only.
 * Empty assignment → no data. Unassigned id → 403.
 * "All"/empty → assigned stores, never the full company set.
 */
export const applyReportScope = (req) => {
  if (!isReportPath(req) || !req.user) return;
  if (isSuperAdminUser(req.user)) return;

  const assignedStores = idsOf(req.user.Store);
  const assignedLocations = idsOf(req.user.Location);
  const storeSet = new Set(assignedStores);
  const locationSet = new Set(assignedLocations);

  const sources = [req.body, req.query, req.filters];
  const requestedStores = [
    ...new Set(sources.flatMap((source) => readIds(source, STORE_KEYS))),
  ];
  const requestedLocations = [
    ...new Set(sources.flatMap((source) => readIds(source, LOCATION_KEYS))),
  ];

  for (const id of requestedStores) {
    if (!storeSet.has(id)) {
      throw new AppError(HTTP_STATUS.FORBIDDEN, labels.accessDenied);
    }
  }
  for (const id of requestedLocations) {
    if (!locationSet.has(id)) {
      throw new AppError(HTTP_STATUS.FORBIDDEN, labels.accessDenied);
    }
  }

  const effectiveStores = requestedStores.length
    ? requestedStores
    : assignedStores.length
      ? assignedStores
      : [REPORT_SCOPE_NO_MATCH];

  if (!req.body || typeof req.body !== "object") req.body = {};
  writeScope(req, effectiveStores);
  req.reportScope = {
    storeIds: effectiveStores,
    locationIds: assignedLocations,
  };
};

/** Scoped store ids injected for a non-admin report request. */
export const scopedReportStoreIds = (filters = {}) => {
  const ids = idsOf(filters?.storeIds);
  return ids.length ? ids : null;
};

export const reportScopeBlocksAll = (filters = {}) => {
  const ids = scopedReportStoreIds(filters);
  return Boolean(ids?.length === 1 && ids[0] === REPORT_SCOPE_NO_MATCH);
};

export const rowMatchesReportStores = (storeId, filters = {}) => {
  const ids = scopedReportStoreIds(filters);
  if (!ids) return true;
  if (ids.length === 1 && ids[0] === REPORT_SCOPE_NO_MATCH) return false;
  const id = textOf(storeId);
  if (!id) return true;
  return ids.includes(id);
};
