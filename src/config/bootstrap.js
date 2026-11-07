import { applySafeObjectIdCast } from "../utils/objectId.js";

// Must run before any mongoose models are registered.
applySafeObjectIdCast();
