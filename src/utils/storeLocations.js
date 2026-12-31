import { Location } from "../modules/setups/userSetups/location/location.model.js";
import { notDeleted } from "./notDeleted.js";
import { idOf, toObjectIds } from "./objectId.js";

/** Canonical Site location name (Head Office belongs only to this location). */
export const SITE_LOCATION_NAME = "Site";

export const isSiteLocationName = (name) =>
  String(name || "")
    .trim()
    .toLowerCase() === SITE_LOCATION_NAME.toLowerCase();

/** Resolve the Site location document id (cached per process). */
let cachedSiteLocationId = undefined;
export const findSiteLocationId = async () => {
  if (cachedSiteLocationId !== undefined) return cachedSiteLocationId;
  const doc = await Location.findOne({
    LocationName: new RegExp(`^${SITE_LOCATION_NAME}$`, "i"),
    ...notDeleted,
  })
    .select("_id")
    .lean();
  cachedSiteLocationId = doc?._id ? String(doc._id) : "";
  return cachedSiteLocationId;
};

export const isSiteLocationId = async (locationId) => {
  const siteId = await findSiteLocationId();
  const needle = String(idOf(locationId) || locationId || "").trim();
  return Boolean(siteId && needle && siteId === needle);
};

/**
 * Store.Location may be a legacy scalar ObjectId or ObjectId[].
 * Always return unique id strings so filters/cascades stay safe.
 */
export const storeLocationIds = (storeOrLocation) => {
  let raw = storeOrLocation;
  if (
    raw != null &&
    typeof raw === "object" &&
    !Array.isArray(raw) &&
    "Location" in raw
  ) {
    raw = raw.Location;
  }

  if (raw == null || raw === "") return [];
  if (Array.isArray(raw)) {
    const seen = new Set();
    const ids = [];
    for (const item of raw) {
      const id = idOf(item);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
    return ids;
  }
  const id = idOf(raw);
  return id ? [id] : [];
};

/** First location id (identical to the only id for legacy single-Location stores). */
export const primaryStoreLocationId = (storeOrLocation) =>
  storeLocationIds(storeOrLocation)[0] || "";

export const storeHasLocation = (storeOrLocation, locationId) => {
  const needle = String(idOf(locationId) || locationId || "").trim();
  if (!needle) return false;
  return storeLocationIds(storeOrLocation).includes(needle);
};

export const storeHasAnyAllowedLocation = (storeOrLocation, allowedSet) => {
  if (!allowedSet || !allowedSet.size) return true;
  return storeLocationIds(storeOrLocation).some((id) => allowedSet.has(id));
};

/** Normalize create/update payload to ObjectId[] (accepts scalar or array). */
export const normalizeStoreLocationInput = (value) => {
  if (value == null || value === "") return [];
  return toObjectIds(Array.isArray(value) ? value : [value]);
};

/** In-memory coerce for lean docs that still have a scalar Location. */
export const coerceStoreLocationField = (store) => {
  if (!store || Array.isArray(store.Location)) return store;
  if (store.Location == null || store.Location === "") return store;
  return { ...store, Location: [store.Location] };
};
