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

/** Max |Dr − Cr| that may post to Administrative Difference Account. */
export const SI_VOUCHER_ROUNDING_MAX = 0.6;

const toCents = (value) => Math.round(money(value) * 100);
const fromCents = (cents) => money(cents / 100);

/** Sundry Debtor shown as nearest rupee; paisa → Difference Account. */
const roundSundryDebtor = (exactNet) => Math.round(money(exactNet));

/**
 * Server-side SI voucher from invoice + Administrative only.
 * FE VoucharData is ignored — no bypass / no empty Account lines.
 *
 * Excel columns as-is (Gst from Gst column only — never invent).
 * Invoice TTS (Bulk Excel) → Dr TTS; receivable = Net − TTS.
 * Customers (Sundry Debtor) = round(TotalAmount / Net − TTS).
 * Round-off → one Difference Account line (≤ SI_VOUCHER_ROUNDING_MAX).
 */
export const buildSalesInvoiceVoucher = (invoice, admin) => {
  const lines = Array.isArray(invoice?.SalesData) ? invoice.SalesData : [];
  const storeId = idHex(invoice?.Store) || undefined;
  const clientId = idHex(invoice?.Client) || undefined;

  const customers = requireAdminAccount(admin, "customers", "Customers");
  const salesRevenue = requireAdminAccount(
    admin,
    "salesRevenue",
    "Sales Revenue",
  );
  const gst = requireAdminAccount(admin, "gst", "GST");
  const advanceTaxAcc = requireAdminAccount(
    admin,
    "advanceTaxForSale",
    "Advance Tax For Sale",
  );
  const distributorDiscount = requireAdminAccount(
    admin,
    "distributorDiscount",
    "Distributor Discount",
  );
  const retailTradeOffers = requireAdminAccount(
    admin,
    "retailTradeOffers",
    "Retail Trade Offers",
  );
  const wholeSaleTradeOffers = requireAdminAccount(
    admin,
    "wholeSaleTradeOffers",
    "Wholesale Trade Offers",
  );
  const retailPowerDrive = requireAdminAccount(
    admin,
    "retailPowerDrive",
    "Retail Power Drive",
  );
  const wholeSaleDeal = requireAdminAccount(
    admin,
    "wholeSaleDeal",
    "Wholesale Deal",
  );
  const specialDiscount = requireAdminAccount(
    admin,
    "specialDiscount",
    "Special Discount",
  );
  const tradeOffer = requireAdminAccount(admin, "tradeOffer", "Trade Offer");
  const retailWholeSale = requireAdminAccount(
    admin,
    "retailWholeSale",
    "Retail Whole Sale",
  );
  const subDistributionPromotion = requireAdminAccount(
    admin,
    "subDistributionPromotion",
    "Sub Distribution Promotion",
  );
  const hotZoneDrive = requireAdminAccount(
    admin,
    "hotZoneDrive",
    "Hot Zone Drive",
  );
  const tts = requireAdminAccount(admin, "tts", "TTS");
  const differenceAccount = requireAdminAccount(
    admin,
    "differenceAccount",
    "Difference Account",
  );

  const excl = money(sumLineField(lines, "TotalValueExclGst"));
  const grossTotal = money(sumLineField(lines, "GrossAmntinclGst"));
  // GST only from Excel / stored Gst column — never invent from Gross − Excl
  const gstTotal = money(sumLineField(lines, "Gst"));
  const grossGap = money(Math.max(grossTotal - excl, 0));
  const salesFold = money(Math.max(grossGap - gstTotal, 0));
  const salesCredit = money(Math.max(excl + salesFold, 0));

  const advTotal = money(sumLineField(lines, "AdvanceTax"));
  const diBspass = money(sumLineField(lines, "diBspass"));
  const rToffer = money(sumLineField(lines, "RToffer"));
  const wToffer = money(sumLineField(lines, "WToffer"));
  const rpDrive = money(sumLineField(lines, "RpDrive"));
  const wholesaleDeal = money(sumLineField(lines, "WHOLESALEDEAL"));
  const special = money(sumLineField(lines, "SPECIALDISCOUNT"));
  const tradeOfferAmount = money(sumLineField(lines, "TradeOffer"));
  const rtWholeSale = money(sumLineField(lines, "RTWholeSale"));
  const subDisTPromotion = money(sumLineField(lines, "SubDisTPromotion"));
  const hotZone = money(sumLineField(lines, "HOTZONEDRIVE"));

  const ttsAmount = money(invoice?.TTS);
  // Excel offer columns + invoice-level TTS
  const discountRows = [
    { amount: diBspass, account: distributorDiscount },
    { amount: rToffer, account: retailTradeOffers },
    { amount: wToffer, account: wholeSaleTradeOffers },
    { amount: rpDrive, account: retailPowerDrive },
    { amount: wholesaleDeal, account: wholeSaleDeal },
    { amount: special, account: specialDiscount },
    { amount: tradeOfferAmount, account: tradeOffer },
    { amount: rtWholeSale, account: retailWholeSale },
    { amount: subDisTPromotion, account: subDistributionPromotion },
    { amount: hotZone, account: hotZoneDrive },
    { amount: ttsAmount, account: tts },
  ];

  const offersTotal = money(
    discountRows.reduce((sum, row) => sum + money(row.amount), 0),
  );

  const linesNet = money(sumLineField(lines, "netAmunt"));
  const savedTotal = money(invoice?.TotalAmount);
  const balancedNet = money(
    Math.max(salesCredit + gstTotal + advTotal - offersTotal, 0),
  );
  // TotalAmount already Net − TTS from Bulk; else linesNet − TTS
  const preferredNet =
    savedTotal > 0
      ? savedTotal
      : linesNet > 0
        ? money(Math.max(linesNet - ttsAmount, 0))
        : 0;
  const exactNet = preferredNet > 0 ? money(preferredNet) : balancedNet;
  const roundedNet = roundSundryDebtor(exactNet);

  const rows = [];

  if (roundedNet > 0) {
    rows.push({
      Account: customers.id,
      Debit: roundedNet,
      Credit: 0,
      ...(storeId ? { store: storeId } : {}),
      ...(clientId ? { Client: clientId } : {}),
    });
  }
  discountRows.forEach((row) => {
    if (row.amount <= 0) return;
    rows.push({
      Account: row.account.id,
      Debit: row.amount,
      Credit: 0,
      ...(storeId ? { store: storeId } : {}),
    });
  });
  if (salesCredit > 0) {
    rows.push({
      Account: salesRevenue.id,
      Debit: 0,
      Credit: salesCredit,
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
  if (advTotal > 0) {
    rows.push({
      Account: advanceTaxAcc.id,
      Debit: 0,
      Credit: advTotal,
      ...(storeId ? { store: storeId } : {}),
    });
  }

  // Gap includes Sundry Debtor round-off + residual float → one Difference line
  let totalDebit = fromCents(
    rows.reduce((sum, row) => sum + toCents(row.Debit), 0),
  );
  let totalCredit = fromCents(
    rows.reduce((sum, row) => sum + toCents(row.Credit), 0),
  );
  const gap = money(totalDebit - totalCredit);
  const absGap = Math.abs(gap);

  const missing = [];
  if (!customers.id) missing.push(customers.missing);
  if (!salesRevenue.id) missing.push(salesRevenue.missing);
  if (gstTotal > 0 && !gst.id) missing.push(gst.missing);
  if (advTotal > 0 && !advanceTaxAcc.id) missing.push(advanceTaxAcc.missing);
  discountRows.forEach((row) => {
    if (row.amount > 0 && !row.account.id) missing.push(row.account.missing);
  });
  if (absGap > 0.009 && absGap <= SI_VOUCHER_ROUNDING_MAX && !differenceAccount.id) {
    missing.push(differenceAccount.missing);
  }
  assertAdminAccountsPresent(admin, missing);

  if (absGap > SI_VOUCHER_ROUNDING_MAX) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceVoucherRoundingTooLarge ||
        `Sales invoice voucher rounding difference ${absGap} exceeds max ${SI_VOUCHER_ROUNDING_MAX}`,
    );
  }

  if (absGap > 0.009 && differenceAccount.id) {
    if (gap > 0) {
      rows.push({
        Account: differenceAccount.id,
        Debit: 0,
        Credit: absGap,
        ...(storeId ? { store: storeId } : {}),
      });
    } else {
      rows.push({
        Account: differenceAccount.id,
        Debit: absGap,
        Credit: 0,
        ...(storeId ? { store: storeId } : {}),
      });
    }
  }

  const finalRows = rows.filter(
    (row) => toCents(row.Debit) > 0 || toCents(row.Credit) > 0,
  );

  totalDebit = fromCents(
    finalRows.reduce((sum, row) => sum + toCents(row.Debit), 0),
  );
  totalCredit = fromCents(
    finalRows.reduce((sum, row) => sum + toCents(row.Credit), 0),
  );

  assertVoucherLinesHaveAccounts(finalRows);

  if (
    totalDebit <= 0 ||
    toCents(totalDebit) !== toCents(totalCredit)
  ) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.distributorSaleInvoiceVoucherBalanceInvalid,
    );
  }

  return {
    VoucharData: finalRows,
    VoucherMainAccount: customers.id,
    TotalDebit: String(totalDebit),
    TotalCredit: String(totalCredit),
    Remarks: `Sales Invoice ${invoice.SalesInvoice || ""}`.trim(),
  };
};
