import { idHex as idOf } from "./objectId.js";
import { isSuperAdminUser } from "./userAccess.js";

const idsOf = (values) =>
  (Array.isArray(values) ? values : [])
    .map((value) => String(idOf(value) || value || "").trim())
    .filter(Boolean);

const storeLocationIds = (store) => {
  const raw = store?.Location;
  const list = Array.isArray(raw) ? raw : raw != null && raw !== "" ? [raw] : [];
  return idsOf(list);
};

/**
 * Store / location scope for transaction screens.
 * Super Admin, or an empty assignment, means no filter.
 * Assigned stores also expose those stores' locations.
 */
export const userStoreLocationAllowed = (access, storeId, locationId, store) => {
  if (!access || isSuperAdminUser(access)) return true;

  const storeIds = idsOf(access.Store);
  const locationIds = idsOf(access.Location);
  const sid = String(idOf(storeId) || storeId || "").trim();
  const lid = String(idOf(locationId) || locationId || "").trim();

  if (storeIds.length && sid && !storeIds.includes(sid)) return false;

  if (!locationIds.length) return true;
  if (!lid) return storeIds.length > 0;

  const allowed = new Set(locationIds);
  // Same union as the form: locations on stores the user may use.
  if (!storeIds.length || storeIds.includes(sid)) {
    storeLocationIds(store).forEach((id) => allowed.add(id));
  }
  return allowed.has(lid);
};
