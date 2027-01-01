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

/** Header discount is pre-GST. Split it by line after-discount, then rebuild GST. */
const applyHeaderDiscount = (lines, headerDiscount) => {
  const discount = Math.max(money(headerDiscount), 0);
  const base = lines.reduce(
    (sum, line) => sum + Math.max(money(line?.ValueAfterDiscout), 0),
    0,
  );
  const capped = Math.min(discount, base);
  if (!lines.length || capped <= 0 || base <= 0) {
    return {
      gst: sumLineField(lines, "Gst"),
      net:
        sumLineField(lines, "netAmunt") || sumLineField(lines, "ValuewithGst"),
    };
  }

  let allocated = 0;
  let gst = 0;
  let net = 0;
  lines.forEach((line, index) => {
    const after = Math.max(money(line?.ValueAfterDiscout), 0);
    const share =
      index === lines.length - 1
        ? money(capped - allocated)
        : money((capped * after) / base);
    if (index !== lines.length - 1) allocated = money(allocated + share);
    const taxable = Math.max(money(after - share), 0);
    const rate = after > 0 ? (Number(line?.Gst) || 0) / after : 0;
    const lineGst = money(taxable * rate);
    gst = money(gst + lineGst);
    net = money(net + taxable + lineGst);
  });
  return { gst, net };
};

/**
 * Server-side PR voucher from invoice + Administrative only.
 * FE payload accounts are ignored — no bypass / no N/A Account lines.
 */
export const buildPurchaseInvoiceVoucher = (invoice, admin) => {
  const lines = Array.isArray(invoice?.PurchaseData) ? invoice.PurchaseData : [];
  const storeId = idHex(invoice?.Store) || undefined;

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
  const advanceTaxAcc = requireAdminAccount(
    admin,
    "advanceTax",
    "Advance Tax",
  );

  const lineDiscount = sumLineField(lines, "discount");
  const afterDiscount = sumLineField(lines, "ValueAfterDiscout");
  const grossFromLines = sumLineField(lines, "GrossAmount");
  const gross =
    grossFromLines > 0 ? grossFromLines : afterDiscount + lineDiscount;

  const headerDiscount = money(invoice?.Discount);
  const headerGst = money(invoice?.GST);
  const advanceTax = money(invoice?.AdvanceTax);
  const adjusted = applyHeaderDiscount(lines, headerDiscount);
  const linesGst = adjusted.gst;
  const linesNet = adjusted.net;
  const discountTotal = money(lineDiscount + headerDiscount);
  const gstTotal = money(linesGst + headerGst);

  const computedCreditors = money(
    (linesNet > 0
      ? linesNet
      : gross - lineDiscount - headerDiscount + linesGst) +
      headerGst +
      advanceTax,
  );
  const savedTotal = money(invoice?.TotalAmount);
  const creditors =
    savedTotal > 0 && Math.abs(savedTotal - computedCreditors) < 0.01
      ? savedTotal
      : computedCreditors > 0
        ? computedCreditors
        : money(gross - discountTotal + gstTotal + advanceTax);

  const missing = [];
  if (!finishedGoods.id) missing.push(finishedGoods.missing);
  if (!vendors.id) missing.push(vendors.missing);
  if (discountTotal > 0 && !purchaseDiscount.id) {
    missing.push(purchaseDiscount.missing);
  }
  if (gstTotal > 0 && !gst.id) missing.push(gst.missing);
  if (advanceTax > 0 && !advanceTaxAcc.id) missing.push(advanceTaxAcc.missing);
  assertAdminAccountsPresent(admin, missing);

  if (gross <= 0 && creditors <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.purchaseInvoiceZeroAmount,
    );
  }

  const rows = [];
  if (gross > 0) {
    rows.push({
      Account: finishedGoods.id,
      Debit: gross,
      Credit: 0,
      ...(storeId ? { store: storeId } : {}),
    });
  }
  if (discountTotal > 0) {
    rows.push({
      Account: purchaseDiscount.id,
      Debit: 0,
      Credit: discountTotal,
      ...(storeId ? { store: storeId } : {}),
    });
  }
  if (gstTotal > 0) {
    rows.push({
      Account: gst.id,
      Debit: gstTotal,
      Credit: 0,
      ...(storeId ? { store: storeId } : {}),
    });
  }
  if (advanceTax > 0) {
    rows.push({
      Account: advanceTaxAcc.id,
      Debit: advanceTax,
      Credit: 0,
      ...(storeId ? { store: storeId } : {}),
    });
  }
  if (creditors > 0) {
    rows.push({
      Account: vendors.id,
      Debit: 0,
      Credit: creditors,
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
    Remarks: `Purchase Invoice ${invoice.PurchaseInvoice || ""}`.trim(),
  };
};
