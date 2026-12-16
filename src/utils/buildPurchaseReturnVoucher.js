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
 * Server-side Prr voucher from return + Administrative only.
 * FE VoucharData is ignored — no bypass / no empty Account lines.
 */
export const buildPurchaseReturnVoucher = (purchaseReturn, admin) => {
  const lines = Array.isArray(purchaseReturn?.PurchaseReturnData)
    ? purchaseReturn.PurchaseReturnData
    : [];
  const storeId = idHex(purchaseReturn?.Store) || undefined;

  const finishedGoods = requireAdminAccount(
    admin,
    "finishedGoods",
    "Finished Goods",
  );
  const vendors = requireAdminAccount(admin, "vendors", "Vendors");
  const purchaseDiscount = requireAdminAccount(
    admin,
    "purchaseDiscount",
    "Purchase Discount",
  );
  const gst = requireAdminAccount(admin, "gst", "GST");

  const lineDiscount = sumLineField(lines, "discount");
  const linesGst = sumLineField(lines, "Gst");
  const afterTaxDiscount = sumLineField(lines, "AfterTaxdiscount");
  const linesNet =
    sumLineField(lines, "netAmunt") || sumLineField(lines, "ValuewithGst");
  const grossFromLines = sumLineField(lines, "GrossAmount");
  const afterDiscount = sumLineField(lines, "ValueAfterDiscout");
  const gross = money(
    grossFromLines > 0 ? grossFromLines : afterDiscount + lineDiscount,
  );
  const discountTotal = money(lineDiscount + afterTaxDiscount);
  const gstTotal = money(linesGst);
  const creditors = money(
    linesNet > 0 ? linesNet : Math.max(gross - discountTotal + gstTotal, 0),
  );
  const fgCredit = gross;

  const missing = [];
  if (fgCredit > 0 && !finishedGoods.id) missing.push(finishedGoods.missing);
  if (creditors > 0 && !vendors.id) missing.push(vendors.missing);
  if (discountTotal > 0 && !purchaseDiscount.id) {
    missing.push(purchaseDiscount.missing);
  }
  if (gstTotal > 0 && !gst.id) missing.push(gst.missing);
  if (!fgCredit && !creditors) {
    missing.push(finishedGoods.missing || "Finished Goods");
    missing.push(vendors.missing || "Vendors");
  }
  assertAdminAccountsPresent(admin, missing);

  const rows = [];
  if (fgCredit > 0) {
    rows.push({
      Account: finishedGoods.id,
      Debit: 0,
      Credit: fgCredit,
      ...(storeId ? { store: storeId } : {}),
    });
  }
  if (discountTotal > 0) {
    rows.push({
      Account: purchaseDiscount.id,
      Debit: discountTotal,
      Credit: 0,
      ...(storeId ? { store: storeId } : {}),
    });
  }
  if (gstTotal > 0) {
    rows.push({
      Account: gst.id,
      Debit: 0,
      Credit: gstTotal,
      ...(storeId ? { store: storeId } : {}),
    });
  }
  if (creditors > 0) {
    rows.push({
      Account: vendors.id,
      Debit: creditors,
      Credit: 0,
      ...(storeId ? { store: storeId } : {}),
    });
  }

  assertVoucherLinesHaveAccounts(rows);

  const totalDebit = money(rows.reduce((sum, row) => sum + money(row.Debit), 0));
  const totalCredit = money(
    rows.reduce((sum, row) => sum + money(row.Credit), 0),
  );
  if (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) > 0.01) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.distributorSaleInvoiceVoucherBalanceInvalid,
    );
  }

  return {
    VoucharData: rows,
    VoucherMainAccount: vendors.id,
    TotalDebit: String(totalDebit),
    TotalCredit: String(totalCredit),
    Remarks: `Purchase Return ${purchaseReturn.PurchaseReturn || ""}`.trim(),
  };
};
