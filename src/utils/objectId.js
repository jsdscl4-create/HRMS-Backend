import mongoose from "mongoose";

/**
 * Valid id string / ObjectId / {_id} → ObjectId.
 * Empty or invalid values → null (never throws).
 */
export const toObjectId = (value) => {
  if (value == null || value === "") return null;

  if (value instanceof mongoose.Types.ObjectId) return value;

  if (typeof value === "object") {
    if (value._id != null && value._id !== value) return toObjectId(value._id);
    if (typeof value.toHexString === "function") {
      try {
        return new mongoose.Types.ObjectId(value.toHexString());
      } catch {
        return null;
      }
    }
  }

  const text = String(value).trim();
  if (!text || !mongoose.Types.ObjectId.isValid(text)) return null;

  try {
    const objectId = new mongoose.Types.ObjectId(text);
    // reject loose matches (e.g. 12-char non-hex that isValid accepts)
    if (String(objectId) !== text.toLowerCase()) return null;
    return objectId;
  } catch {
    return null;
  }
};

/** Unique valid ObjectIds from a list; skips empty/invalid. */
export const toObjectIds = (values) => {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  const ids = [];

  for (const value of values) {
    const objectId = toObjectId(value);
    if (!objectId) continue;
    const key = String(objectId);
    if (seen.has(key)) continue;
    seen.add(key);
    ids.push(objectId);
  }

  return ids;
};

/**
 * sanitizeFilter-safe `{ $in: ObjectId[] }`.
 * Returns null when there are no valid ids (caller should skip the query).
 */
export const objectIdIn = (values) => {
  const ids = toObjectIds(values);
  if (!ids.length) return null;
  return mongoose.trusted({ $in: ids });
};

/** `_id` equality filter, or null if id is empty/invalid. */
export const objectIdEq = (value) => {
  const objectId = toObjectId(value);
  return objectId || null;
};

/** `_id` or bare value → trimmed string (empty if missing). */
export const idOf = (value) => {
  if (value == null || value === "") return "";
  return String(value?._id ?? value).trim();
};

/**
 * Match a ref that may be stored as ObjectId OR legacy hex string.
 * Aggregation $match does not cast like find(), so both forms are required.
 */
export const refIdMatch = (value) => {
  const objectId = toObjectId(value);
  if (!objectId) {
    const text = idOf(value);
    return text || null;
  }
  const hex = String(objectId);
  return mongoose.trusted({ $in: [objectId, hex] });
};

/** Valid ObjectId only → hex string, else null. */
export const idHex = (value) => {
  const objectId = toObjectId(value);
  return objectId ? String(objectId) : null;
};

/**
 * Line/doc product ref → id string.
 * Tries keys in order (default: product, productId, productName).
 */
const PRODUCT_ID_KEYS = ["product", "productId", "productName"];

export const productIdFromRow = (row, keys = PRODUCT_ID_KEYS) => {
  if (!row || typeof row !== "object") return "";
  // Array.map(productIdFromRow) second arg index hota hai, usay ignore karo
  const fields = Array.isArray(keys) ? keys : PRODUCT_ID_KEYS;
  for (const key of fields) {
    const id = idOf(row[key]);
    if (id) return id;
  }
  return "";
};

/**
 * Any id-like value → preferred ObjectId hex, else trimmed string.
 * Use for stock-flow / legacy refs that may not always be ObjectIds.
 */
export const productIdOf = (value) => {
  const objectId = toObjectId(value);
  if (objectId) return String(objectId);
  return idOf(value);
};

const QUERY_OPS = new Set([
  "$in",
  "$nin",
  "$ne",
  "$eq",
  "$gt",
  "$gte",
  "$lt",
  "$lte",
  "$regex",
  "$options",
  "$exists",
  "$size",
  "$type",
  "$elemMatch",
  "$all",
  "$mod",
  "$not",
]);

const LOGICAL_OPS = new Set(["$or", "$and", "$nor"]);

const isPlainObject = (value) =>
  value != null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  !(value instanceof Date) &&
  !(value instanceof mongoose.Types.ObjectId) &&
  !(value instanceof RegExp) &&
  Buffer.isBuffer?.(value) !== true;

/**
 * Walk a Mongoose filter and wrap operator objects with mongoose.trusted().
 * Required when sanitizeFilter is on — otherwise `$in` / `$ne` / `$gte` etc.
 * are stripped and queries silently return 0 rows (GL empty-accounts bug).
 */
export const trustFilterOperators = (filter) => {
  if (!isPlainObject(filter)) return filter;
  if (typeof mongoose.isTrusted === "function" && mongoose.isTrusted(filter)) {
    return filter;
  }

  const out = {};
  for (const [key, value] of Object.entries(filter)) {
    // $or / $and / $nor — sanitizeFilter recurses; trust each clause
    if (LOGICAL_OPS.has(key) && Array.isArray(value)) {
      out[key] = value.map((item) => trustFilterOperators(item));
      continue;
    }

    if (isPlainObject(value)) {
      if (typeof mongoose.isTrusted === "function" && mongoose.isTrusted(value)) {
        out[key] = value;
        continue;
      }
      const keys = Object.keys(value);
      const hasQueryOp = keys.some(
        (op) => QUERY_OPS.has(op) || op.startsWith("$"),
      );
      // { field: { $in: [...] } } / { $ne: true } → must be trusted
      if (hasQueryOp) {
        out[key] = mongoose.trusted(value);
        continue;
      }
      out[key] = trustFilterOperators(value);
      continue;
    }

    out[key] = value;
  }
  return out;
};

/**
 * App-wide: auto-trust Mongo operators before sanitizeFilter runs.
 * Patches Query._castConditions (single choke point for find/update/delete).
 * Call once in bootstrap.js (before or with DB connect).
 */
export const applyTrustedQueryOperators = () => {
  if (mongoose.__pdTrustedQueryApplied) return;

  const Query = mongoose.Query;
  const originalCastConditions = Query.prototype._castConditions;

  Query.prototype._castConditions = function pdTrustedCastConditions() {
    try {
      if (this._conditions && typeof this._conditions === "object") {
        this._conditions = trustFilterOperators(this._conditions);
      }
    } catch {
      /* leave query unchanged */
    }
    return originalCastConditions.apply(this, arguments);
  };

  mongoose.__pdTrustedQueryApplied = true;
};

/**
 * Soften ObjectId casting app-wide: empty / invalid values → null (never throw).
 * Fixes CastError on populate/$in when legacy refs are "" or non-ids like "admin".
 * Call once before models are used (bootstrap.js / db.js).
 */
export const applySafeObjectIdCast = () => {
  const ObjectIdType = mongoose.Schema.Types.ObjectId;
  if (ObjectIdType.prototype.__pdSafeCastApplied) return;

  const originalCast = ObjectIdType.prototype.cast;

  ObjectIdType.prototype.cast = function castObjectId(value, ...rest) {
    if (value === "" || value === null || value === undefined) {
      return null;
    }

    if (value instanceof mongoose.Types.ObjectId) {
      return value;
    }

    if (typeof value === "string") {
      const text = value.trim();
      if (!text) return null;
      if (!mongoose.Types.ObjectId.isValid(text)) return null;
      try {
        const objectId = new mongoose.Types.ObjectId(text);
        // reject loose matches (e.g. 12-char non-hex that isValid accepts)
        if (String(objectId) !== text.toLowerCase()) return null;
        return objectId;
      } catch {
        return null;
      }
    }

    if (typeof value === "object" && value._id != null && value._id !== value) {
      return castObjectId.call(this, value._id, ...rest);
    }

    try {
      return originalCast.call(this, value, ...rest);
    } catch {
      return null;
    }
  };

  ObjectIdType.prototype.__pdSafeCastApplied = true;
};
