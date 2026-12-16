import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { money } from "./number.js";
import { idHex } from "./objectId.js";
import {
  assertAdminAccountsPresent,
  assertVoucherLinesHaveAccounts,
  requireAdminAccount,
  sumLineField,
} from "./assertAdminVoucherAccounts.js";

/**
 * Server-side ETO voucher from transfer + Administrative Finished Goods.
 * External Account comes from the transfer doc (not FE voucher lines).
 */
export const buildTransferOutVoucher = (transfer, admin) => {
  const lines = Array.isArray(transfer?.TransferData)
    ? transfer.TransferData
    : [];
  const storeFrom = idHex(transfer?.StoreFrom) || undefined;
  const storeTo = idHex(transfer?.StoreTo) || undefined;
  const isInternal =
    String(transfer?.TransferType || "").trim() === "Internal Transfer";
  const externalAccount = idHex(transfer?.Account);
  const finishedGoods = requireAdminAccount(
    admin,
    "finishedGoods",
    "Finished Goods",
  );

  const gross = money(
    sumLineField(lines, "GrossAmount") ||
      sumLineField(lines, "value") ||
      sumLineField(lines, "GrossAmntinclGst"),
  );

  if (gross <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.distributorSaleInvoiceVoucherBalanceInvalid,
    );
  }

  const missing = [];
  if (!finishedGoods.id) missing.push(finishedGoods.missing);
  if (!isInternal && !externalAccount) missing.push("Account");
  assertAdminAccountsPresent(admin, missing);

  const rows = [];
  if (isInternal) {
    rows.push({
      Account: finishedGoods.id,
      Debit: gross,
      Credit: 0,
      ...(storeTo ? { store: storeTo } : {}),
    });
    rows.push({
      Account: finishedGoods.id,
      Debit: 0,
      Credit: gross,
      ...(storeFrom ? { store: storeFrom } : {}),
    });
  } else {
    rows.push({
      Account: externalAccount,
      Debit: gross,
      Credit: 0,
      ...(storeTo ? { store: storeTo } : {}),
    });
    rows.push({
      Account: finishedGoods.id,
      Debit: 0,
      Credit: gross,
      ...(storeTo ? { store: storeTo } : {}),
    });
  }

  assertVoucherLinesHaveAccounts(rows);

  return {
    VoucharData: rows,
    VoucherMainAccount: isInternal ? finishedGoods.id : externalAccount,
    TotalDebit: String(gross),
    TotalCredit: String(gross),
    Remarks: `Transfer Out ${transfer.TransferCode || ""}`.trim(),
  };
};
