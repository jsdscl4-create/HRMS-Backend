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

/** Max |Dr − Cr| that may post to Administrative Difference Account (same as SI). */
export const SR_VOUCHER_ROUNDING_MAX = 0.55;

const toCents = (value) => Math.round(money(value) * 100);
const fromCents = (cents) => money(cents / 100);

/** Whole rupees — Net Amount on Total Sales / Sundry Debtor. */
export const roundSalesReturnNetAmount = (exactNet) =>
  Math.round(money(exactNet));

const salesReturnLinesOf = (invoice) => {
  if (Array.isArray(invoice?.SalesData) && invoice.SalesData.length) {
    return invoice.SalesData;
  }
  if (
    Array.isArray(invoice?.SalesReturnData) &&
    invoice.SalesReturnData.length
  ) {
    return invoice.SalesReturnData;
  }
  return [];
};

/**
 * Server-side SR voucher from return + Administrative only.
 * FE VoucharData is ignored — no bypass / no empty Account lines.
 *
 * Like SI net rounding, but Net goes to Total Sales (not Debtor-first):
 *   Dr Total Sales (Sales Revenue) ← round(Net)
 *   Cr Customers (Sundry Debtor) ← round(Net)
 *   GST / Adv / offer lines kept for GL detail
 *   Sales debit derived so books balance around round(Net):
 *     Sales = round(Net) − GST − Adv + offers
 *   Residual |Dr − Cr| ≤ SR_VOUCHER_ROUNDING_MAX → Difference Account
 */
export const buildSalesReturnVoucher = (invoice, admin) => {
  const lines = salesReturnLinesOf(invoice);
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
  const differenceAccount = requireAdminAccount(
    admin,
    "differenceAccount",
    "Difference Account",
  );

  const excl = money(sumLineField(lines, "TotalValueExclGst"));
  const gstTotal = money(sumLineField(lines, "Gst"));
  const advTotal = money(sumLineField(lines, "AdvanceTax"));
  const diBspass = money(sumLineField(lines, "diBspass"));
  const rToffer = money(sumLineField(lines, "RToffer"));
  const wToffer = money(sumLineField(lines, "WToffer"));
  const rpDrive = money(sumLineField(lines, "RpDrive"));
  const wholesaleDeal = money(sumLineField(lines, "WHOLESALEDEAL"));
  const discountTotal = money(sumLineField(lines, "discount"));
  const special = money(
    Math.max(
      discountTotal - diBspass - rToffer - wToffer - rpDrive - wholesaleDeal,
      0,
    ),
  );
  // New SR has no TTS. Legacy saved lines may still carry TTS — keep for voucher balance.
  const legacyTts = money(sumLineField(lines, "TTS"));
  const linesNet = money(sumLineField(lines, "netAmunt"));
  const exactNet = money(
    linesNet > 0
      ? linesNet
      : Math.max(
          excl +
            gstTotal +
            advTotal -
            diBspass -
            rToffer -
            wToffer -
            rpDrive -
            wholesaleDeal -
            special -
            legacyTts,
          0,
        ),
  );
  const roundedNet = roundSalesReturnNetAmount(exactNet);

  const discountRows = [
    { amount: diBspass, account: distributorDiscount },
    { amount: rToffer, account: retailTradeOffers },
    { amount: wToffer, account: wholeSaleTradeOffers },
    { amount: rpDrive, account: retailPowerDrive },
    { amount: wholesaleDeal, account: wholeSaleDeal },
    { amount: special, account: specialDiscount },
    { amount: legacyTts, account: tts },
  ];
  const offersTotal = money(
    discountRows.reduce((sum, row) => sum + money(row.amount), 0),
  );

  /**
   * Net drives Total Sales: derive Sales so
   *   Dr (Sales + GST + Adv) = Cr (offers + round(Net))
   * ⇒ Sales = round(Net) − GST − Adv + offers
   * When GST/offers are 0, Sales = round(Net) exactly (Net on Total Sales).
   */
  const salesDebit = money(
    Math.max(roundedNet - gstTotal - advTotal + offersTotal, 0),
  );

  const missing = [];
  if (!customers.id) missing.push(customers.missing);
  if (!salesRevenue.id) missing.push(salesRevenue.missing);
  if (gstTotal > 0 && !gst.id) missing.push(gst.missing);
  if (advTotal > 0 && !advanceTaxAcc.id) missing.push(advanceTaxAcc.missing);
  discountRows.forEach((row) => {
    if (row.amount > 0 && !row.account.id) missing.push(row.account.missing);
  });

  if (roundedNet <= 0 && salesDebit <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceReturnVoucherBalanceInvalid,
    );
  }

  const rows = [];

  if (salesDebit > 0) {
    rows.push({
      Account: salesRevenue.id,
      Debit: salesDebit,
      Credit: 0,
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
  if (advTotal > 0) {
    rows.push({
      Account: advanceTaxAcc.id,
      Debit: advTotal,
      Credit: 0,
      ...(storeId ? { store: storeId } : {}),
    });
  }
  discountRows.forEach((row) => {
    if (row.amount <= 0) return;
    rows.push({
      Account: row.account.id,
      Debit: 0,
      Credit: row.amount,
      ...(storeId ? { store: storeId } : {}),
    });
  });
  if (roundedNet > 0) {
    rows.push({
      Account: customers.id,
      Debit: 0,
      Credit: roundedNet,
      ...(storeId ? { store: storeId } : {}),
      ...(clientId ? { Client: clientId } : {}),
    });
  }

  let totalDebit = fromCents(
    rows.reduce((sum, row) => sum + toCents(row.Debit), 0),
  );
  let totalCredit = fromCents(
    rows.reduce((sum, row) => sum + toCents(row.Credit), 0),
  );
  const gap = money(totalDebit - totalCredit);
  const absGap = Math.abs(gap);

  if (
    absGap > 0.009 &&
    absGap <= SR_VOUCHER_ROUNDING_MAX &&
    !differenceAccount.id
  ) {
    missing.push(differenceAccount.missing);
  }
  assertAdminAccountsPresent(admin, missing);

  if (absGap > SR_VOUCHER_ROUNDING_MAX) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceVoucherRoundingTooLarge ||
        `Sales return voucher rounding difference ${absGap} exceeds max ${SR_VOUCHER_ROUNDING_MAX}`,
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

  if (totalDebit <= 0 || toCents(totalDebit) !== toCents(totalCredit)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceReturnVoucherBalanceInvalid,
    );
  }

  return {
    VoucharData: finalRows,
    VoucherMainAccount: customers.id,
    TotalDebit: String(totalDebit),
    TotalCredit: String(totalCredit),
    Remarks: `Sales Return ${invoice.SalesReturnNumber || ""}`.trim(),
    roundedNet,
  };
};
