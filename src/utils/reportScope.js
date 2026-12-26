/** Impossible store id so an empty assignment never means "all stores". */
export const REPORT_SCOPE_NO_MATCH = "000000000000000000000000";

const idsOf = (values) =>
  (Array.isArray(values) ? values : [])
    .map((value) => String(value?._id ?? value ?? "").trim())
    .filter(Boolean);

const textOf = (value) => String(value ?? "").trim();

/**
 * Report results follow the report's own filters.
 * Store / Location assignment stays on transaction and setup screens.
 * Chart of Accounts assignment is applied by each report query.
 */
export const applyReportScope = () => {};

/** Store ids already present on the report request, if the caller sent any. */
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
