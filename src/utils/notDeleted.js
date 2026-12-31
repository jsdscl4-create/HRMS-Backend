import mongoose from "mongoose";

/**
 * Old DBs often omit softDelete. sanitizeFilter requires trusted() for $ne.
 */
export const notDeleted = {
  softDelete: mongoose.trusted({ $ne: true }),
};
