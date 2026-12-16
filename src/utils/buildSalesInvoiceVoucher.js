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

const toCents = (value) => Math.round(money(value) * 100);
const fromCents = (cents) => money(cents / 100);

/**
 * Header TTS is saved as sum(line.TradeOffer) on create/bulk — do not add both.
 */
const resolveTtsTotal = (lineTrade, headerTts) => {
  const trade = money(lineTrade);
  const header = money(headerTts);
  if (trade > 0 && header > 0 && Math.abs(header - trade) < 0.02) {
    return header;
  }
  if (header > 0 && trade > 0) {
    return money(Math.max(header, trade));
  }
  return money(header || trade);
};

/** Force Dr === Cr in integer cents (avoids 0.01 float false-pass). */
const forceBalanceCents = (rows, { customersId, salesRevenueId, gstId }) => {
  let debitCents = rows.reduce((sum, row) => sum + toCents(row.Debit), 0);
  let creditCents = rows.reduce((sum, row) => sum + toCents(row.Credit), 0);
  const gap = debitCents - creditCents;
  if (gap === 0) return rows;

  const gstRow = rows.find(
    (row) => String(row.Account) === String(gstId) && toCents(row.Credit) > 0,
  );
  const salesRow = rows.find(
    (row) =>
      String(row.Account) === String(salesRevenueId) && toCents(row.Credit) > 0,
  );
  const customerRow = rows.find(
    (row) =>
      String(row.Account) === String(customersId) && toCents(row.Debit) > 0,
  );

  if (gap > 0 && (gstRow || salesRow)) {
    const adjustRow = gstRow || salesRow;
    adjustRow.Credit = fromCents(toCents(adjustRow.Credit) + gap);
  } else if (gap < 0 && customerRow) {
    customerRow.Debit = fromCents(
      Math.max(0, toCents(customerRow.Debit) + gap),
    );
  } else if (gstRow || salesRow) {
    const adjustRow = gstRow || salesRow;
    adjustRow.Credit = fromCents(
      Math.max(0, toCents(adjustRow.Credit) + gap),
    );
  } else if (customerRow && gap > 0) {
    customerRow.Debit = fromCents(
      Math.max(0, toCents(customerRow.Debit) - gap),
    );
  }

  return rows.filter(
    (row) => toCents(row.Debit) > 0 || toCents(row.Credit) > 0,
  );
};

/**
 * Server-side SI voucher from invoice + Administrative only.
 * FE VoucharData is ignored — no bypass / no empty Account lines.
 *
 * Gst = stored line Gst only (Excel / form) — never invent from Gross − Excl.
 * Any Gross − Excl − Gst gap is folded into Sales Revenue so Dr = Cr.
 * Customer debit uses balanced identity (not raw TotalAmount) to avoid 1-paisa drift.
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
    "advanceTax",
    "Advance Tax",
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
  const tts = requireAdminAccount(admin, "tts", "TTS");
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

  const excl = money(sumLineField(lines, "TotalValueExclGst"));
  const grossTotal = money(sumLineField(lines, "GrossAmntinclGst"));
  const storedGst = money(sumLineField(lines, "Gst"));
  const gstTotal = storedGst;
  const grossGap = money(Math.max(grossTotal - excl, 0));
  const salesFold = money(Math.max(grossGap - storedGst, 0));
  const salesCredit = money(Math.max(excl + salesFold, 0));

  const advTotal = money(sumLineField(lines, "AdvanceTax"));
  const diBspass = money(sumLineField(lines, "diBspass"));
  const rToffer = money(sumLineField(lines, "RToffer"));
  const wToffer = money(sumLineField(lines, "WToffer"));
  const rpDrive = money(sumLineField(lines, "RpDrive"));
  const wholesaleDeal = money(sumLineField(lines, "WHOLESALEDEAL"));
  const special = money(sumLineField(lines, "SPECIALDISCOUNT"));
  const rtWholeSale = money(sumLineField(lines, "RTWholeSale"));
  const subDisTPromotion = money(sumLineField(lines, "SubDisTPromotion"));
  const hotZone = money(sumLineField(lines, "HOTZONEDRIVE"));
  const trade = money(sumLineField(lines, "TradeOffer"));
  const ttsTotal = resolveTtsTotal(trade, invoice?.TTS);

  const discountRows = [
    { amount: diBspass, account: distributorDiscount },
    { amount: rToffer, account: retailTradeOffers },
    { amount: wToffer, account: wholeSaleTradeOffers },
    { amount: rpDrive, account: retailPowerDrive },
    { amount: wholesaleDeal, account: wholeSaleDeal },
    { amount: special, account: specialDiscount },
    { amount: rtWholeSale, account: retailWholeSale },
    { amount: subDisTPromotion, account: subDistributionPromotion },
    { amount: hotZone, account: hotZoneDrive },
    { amount: ttsTotal, account: tts },
  ];

  const offersTotal = money(
    discountRows.reduce((sum, row) => sum + money(row.amount), 0),
  );

  // Always identity net so Dr/Cr match — do not use raw TotalAmount (float drift).
  const net = money(
    Math.max(salesCredit + gstTotal + advTotal - offersTotal, 0),
  );

  const missing = [];
  if (!customers.id) missing.push(customers.missing);
  if (!salesRevenue.id) missing.push(salesRevenue.missing);
  if (gstTotal > 0 && !gst.id) missing.push(gst.missing);
  if (advTotal > 0 && !advanceTaxAcc.id) missing.push(advanceTaxAcc.missing);
  discountRows.forEach((row) => {
    if (row.amount > 0 && !row.account.id) missing.push(row.account.missing);
  });
  assertAdminAccountsPresent(admin, missing);

  const rows = [];

  if (net > 0) {
    rows.push({
      Account: customers.id,
      Debit: net,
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

  const finalRows = forceBalanceCents(rows, {
    customersId: customers.id,
    salesRevenueId: salesRevenue.id,
    gstId: gst.id,
  });

  const totalDebit = fromCents(
    finalRows.reduce((sum, row) => sum + toCents(row.Debit), 0),
  );
  const totalCredit = fromCents(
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
