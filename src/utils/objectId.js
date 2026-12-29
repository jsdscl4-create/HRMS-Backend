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
  const values = idMatchList(value == null || value === "" ? [] : [value]);
  if (!values.length) {
    const text = idOf(value);
    return text || null;
  }
  return mongoose.trusted({ $in: values });
};

/**
 * Unique match values for id filters: each valid id as hex string AND ObjectId.
 * Non-id strings are kept as-is so mixed lists still work.
 */
export const idMatchList = (ids = []) => {
  const list = Array.isArray(ids) ? ids : ids == null || ids === "" ? [] : [ids];
  const values = [];
  const seen = new Set();

  const push = (value, key) => {
    if (seen.has(key)) return;
    seen.add(key);
    values.push(value);
  };

  for (const id of list) {
    const text = idOf(id);
    if (!text) continue;
    push(text, `s:${text}`);
    const objectId = toObjectId(text);
    if (objectId) push(objectId, `o:${String(objectId)}`);
  }

  return values;
};

/** sanitizeFilter-safe `{ $in: [string, ObjectId, ...] }`, or null when empty. */
export const idIn = (ids = []) => {
  const values = idMatchList(ids);
  if (!values.length) return null;
  return mongoose.trusted({ $in: values });
};

const DUAL_LOGICAL = new Set(["$or", "$and", "$nor"]);

const isDualPlainObject = (value) =>
  value != null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  !(value instanceof Date) &&
  !(value instanceof mongoose.Types.ObjectId) &&
  !(value instanceof RegExp) &&
  Buffer.isBuffer?.(value) !== true;

const expandIdValues = (values) => {
  const out = [];
  const seen = new Set();
  let sawId = false;

  const push = (value, key) => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push(value);
  };

  for (const value of values || []) {
    const objectId = toObjectId(value);
    if (objectId) {
      sawId = true;
      const hex = String(objectId);
      push(objectId, `o:${hex}`);
      push(hex, `s:${hex}`);
      continue;
    }
    if (value == null) {
      push(value, "n:null");
      continue;
    }
    push(value, `x:${typeof value}:${String(value)}`);
  }

  return sawId ? out : values;
};

/**
 * Rewrite id equality / $in / $nin / $ne so both string and ObjectId forms match.
 * Safe to run after Mongoose casting — cast turns hex strings into ObjectIds
 * and would otherwise miss legacy string-stored refs.
 */
export const expandDualIdFilter = (filter) => {
  if (!isDualPlainObject(filter)) return filter;

  for (const [key, value] of Object.entries(filter)) {
    if (DUAL_LOGICAL.has(key) && Array.isArray(value)) {
      for (const clause of value) expandDualIdFilter(clause);
      continue;
    }

    if (key === "$elemMatch" || key === "$not") {
      expandDualIdFilter(value);
      continue;
    }

    if (key.startsWith("$")) continue;

    const objectId = toObjectId(value);
    if (objectId) {
      filter[key] = mongoose.trusted({
        $in: [objectId, String(objectId)],
      });
      continue;
    }

    if (!isDualPlainObject(value)) continue;

    if (typeof mongoose.isTrusted === "function" && mongoose.isTrusted(value)) {
      // trusted operator objects are still plain; fall through
    }

    if (value.$regex != null) continue;

    let changed = false;
    const next = { ...value };

    if (Object.prototype.hasOwnProperty.call(value, "$eq")) {
      const eqId = toObjectId(value.$eq);
      if (eqId) {
        delete next.$eq;
        next.$in = expandIdValues([...(next.$in || []), eqId]);
        changed = true;
      }
    }

    if (Object.prototype.hasOwnProperty.call(value, "$ne")) {
      const neId = toObjectId(value.$ne);
      if (neId) {
        delete next.$ne;
        next.$nin = expandIdValues([...(next.$nin || []), neId]);
        changed = true;
      }
    }

    if (Array.isArray(value.$in)) {
      const expanded = expandIdValues(value.$in);
      if (expanded !== value.$in) {
        next.$in = expanded;
        changed = true;
      }
    }

    if (Array.isArray(value.$nin)) {
      const expanded = expandIdValues(value.$nin);
      if (expanded !== value.$nin) {
        next.$nin = expanded;
        changed = true;
      }
    }

    if (changed) {
      filter[key] = mongoose.trusted(next);
      continue;
    }

    const nestedKeys = Object.keys(value);
    const hasOp = nestedKeys.some((op) => op.startsWith("$"));
    if (!hasOp) expandDualIdFilter(value);
  }

  return filter;
};

/** Walk aggregate $match / $lookup / $facet / $unionWith pipelines. */
export const expandDualIdPipeline = (pipeline) => {
  if (!Array.isArray(pipeline)) return pipeline;

  for (const stage of pipeline) {
    if (!isDualPlainObject(stage)) continue;
    if (stage.$match) expandDualIdFilter(stage.$match);
    if (Array.isArray(stage.$lookup?.pipeline)) {
      expandDualIdPipeline(stage.$lookup.pipeline);
    }
    if (Array.isArray(stage.$unionWith?.pipeline)) {
      expandDualIdPipeline(stage.$unionWith.pipeline);
    }
    if (isDualPlainObject(stage.$facet)) {
      for (const sub of Object.values(stage.$facet)) {
        if (Array.isArray(sub)) expandDualIdPipeline(sub);
      }
    }
  }

  return pipeline;
};

/**
 * App-wide: after Mongoose casts a query, re-add the other id form.
 * Also rewrites Model.aggregate $match stages (aggregate does not cast).
 * Native collection queries still need idMatchList at the call site.
 */
export const applyDualIdMatch = () => {
  if (mongoose.__pdDualIdMatchApplied) return;

  const Query = mongoose.Query;
  const originalCastConditions = Query.prototype._castConditions;
  Query.prototype._castConditions = function pdDualIdCastConditions() {
    const result = originalCastConditions.apply(this, arguments);
    try {
      if (this._conditions && typeof this._conditions === "object") {
        expandDualIdFilter(this._conditions);
      }
    } catch {
      /* leave query unchanged */
    }
    return result;
  };

  const Aggregate = mongoose.Aggregate;
  if (Aggregate?.prototype) {
    const originalExec = Aggregate.prototype.exec;
    Aggregate.prototype.exec = function pdDualIdAggregateExec() {
      try {
        expandDualIdPipeline(this._pipeline);
      } catch {
        /* leave pipeline unchanged */
      }
      return originalExec.apply(this, arguments);
    };

    const originalCursor = Aggregate.prototype.cursor;
    if (typeof originalCursor === "function") {
      Aggregate.prototype.cursor = function pdDualIdAggregateCursor() {
        try {
          expandDualIdPipeline(this._pipeline);
        } catch {
          /* leave pipeline unchanged */
        }
        return originalCursor.apply(this, arguments);
      };
    }
  }

  mongoose.__pdDualIdMatchApplied = true;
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
