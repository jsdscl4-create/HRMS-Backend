import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { Administrative } from "../modules/setups/accountSetups/administrative/administrative.model.js";
import {
  normalizeAdministrativeAccounts,
  resolveAdminAccountId,
} from "./administrativeAccounts.js";
import { asNum } from "./number.js";
import { idHex } from "./objectId.js";

const adminMissingMessage = (names = []) => {
  const list = (Array.isArray(names) ? names : []).filter(Boolean);
  const base =
    labels.purchaseInvoiceAdminAccountsMissing ||
    labels.distributorSaleInvoiceAdminAccountsMissing;
  return list.length ? `${base}: ${list.join(", ")}` : base;
};

/** Fresh Administrative doc (strict — no COA name guess). */
export const loadAdministrativeStrict = async () => {
  const raw = await Administrative.findOne({}).lean();
  return normalizeAdministrativeAccounts(raw || {});
};

/** Reject voucher lines with empty / invalid Account (stops N/A lines). */
export const assertVoucherLinesHaveAccounts = (voucharData = []) => {
  const rows = Array.isArray(voucharData) ? voucharData : [];
  if (!rows.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.distributorSaleInvoiceAdminAccountsMissing,
    );
  }
  for (const row of rows) {
    if (!idHex(row?.Account)) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.distributorSaleInvoiceAdminAccountsMissing,
      );
    }
  }
};

/** Throw when required Administrative control accounts are missing. */
export const assertAdminAccountsPresent = (admin, missingNames = []) => {
  const missing = (Array.isArray(missingNames) ? missingNames : []).filter(
    Boolean,
  );
  if (missing.length) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, adminMissingMessage(missing));
  }
  if (!admin) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.distributorSaleInvoiceAdminNotFound,
    );
  }
};

export const requireAdminAccount = (admin, key, label) => {
  const id = resolveAdminAccountId(admin, key);
  if (!id) return { id: null, missing: label };
  return { id, missing: null };
};

export const sumLineField = (lines = [], field) =>
  (Array.isArray(lines) ? lines : []).reduce(
    (sum, line) => sum + asNum(line?.[field]),
    0,
  );
