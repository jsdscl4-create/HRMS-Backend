import {
  applySafeObjectIdCast,
  applyTrustedQueryOperators,
} from "../utils/objectId.js";

// Must run before any mongoose models are registered.
applySafeObjectIdCast();
// sanitizeFilter-safe $in / $ne / $gte — prevents silent empty query results
applyTrustedQueryOperators();
