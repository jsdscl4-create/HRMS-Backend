import { toObjectId } from "./objectId.js";

export const asNum = (value) => {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : 0;
};

/** Caches string → ObjectId conversions while attaching lookups. */
export const oidCache = () => {
  const cache = new Map();
  return (v) => {
    const key = String(v ?? "").trim();
    if (!key) return null;
    if (!cache.has(key)) cache.set(key, toObjectId(key) || null);
    return cache.get(key);
  };
};

/**
 * Legacy collections store ids as strings while newer ones use ObjectId —
 * match both so one query works for either.
 */
export const oidList = (ids = []) => {
  const values = [];
  for (const id of ids) {
    const text = String(id || "").trim();
    if (!text) continue;
    values.push(text);
    const objectId = toObjectId(text);
    if (objectId) values.push(objectId);
  }
  return values;
};

export const storeMatch = (stores = []) => {
  const values = oidList(stores);
  if (!values.length) return null;
  return { Store: { $in: values } };
};

/** Load documents by _id straight from the driver (skips mongoose casting). */
export const loadByIds = async (db, collectionName, ids, projection) => {
  if (!ids.size) return new Map();
  let docs = [];
  try {
    docs = await db
      .collection(collectionName)
      .find({ _id: { $in: [...ids.values()] } }, { projection })
      .toArray();
  } catch {
    docs = [];
  }
  return new Map(docs.map((doc) => [String(doc._id), doc]));
};
