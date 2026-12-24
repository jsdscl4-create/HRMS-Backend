const isProvided = (value) =>
  value !== undefined && value !== null && value !== "";

const toNum = (value) => {
  const next = Number(value);
  return Number.isFinite(next) ? next : 0;
};

/**
 * When claimable or unclaimable is provided (including 0),
 * Scheme is claimable + unclaimable. Missing side counts as 0.
 * When both are omitted, keep the submitted Scheme.
 */
export const applyLineSchemeFromClaims = (line = {}) => {
  const claimableProvided = isProvided(line.ClaimableScheme);
  const unclaimableProvided = isProvided(line.UnclaimableScheme);
  const claimable = claimableProvided ? toNum(line.ClaimableScheme) : null;
  const unclaimable = unclaimableProvided ? toNum(line.UnclaimableScheme) : null;

  const next = {
    ...line,
    ClaimableScheme: claimableProvided ? claimable : null,
    UnclaimableScheme: unclaimableProvided ? unclaimable : null,
  };

  if (claimableProvided || unclaimableProvided) {
    next.Scheme = (claimable ?? 0) + (unclaimable ?? 0);
  }

  return next;
};

export const applyPriceListSchemes = (lines = []) =>
  (Array.isArray(lines) ? lines : []).map(applyLineSchemeFromClaims);
