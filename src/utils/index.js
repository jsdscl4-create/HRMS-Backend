import crypto from "node:crypto";

export const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
export const hashToken = (t) =>
  crypto.createHash("sha256").update(t).digest("hex");
