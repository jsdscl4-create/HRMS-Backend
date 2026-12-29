import {
  applyDualIdMatch,
  applySafeObjectIdCast,
  applyTrustedQueryOperators,
} from "../utils/objectId.js";

// Must run before any mongoose models are registered.
applySafeObjectIdCast();
// sanitizeFilter-safe $in / $ne / $gte — prevents silent empty query results
applyTrustedQueryOperators();
// ID filters match both legacy string refs and ObjectId refs
applyDualIdMatch();
