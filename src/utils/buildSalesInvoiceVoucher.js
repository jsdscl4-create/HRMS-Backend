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
 * Server-side SI voucher from invoice + Administrative only.
 * FE VoucharData is ignored — no bypass / no empty Account lines.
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

  const excl = sumLineField(lines, "TotalValueExclGst");
  const grossTotal = sumLineField(lines, "GrossAmntinclGst");
  const storedGst = sumLineField(lines, "Gst");
  const derivedGst = Math.max(grossTotal - excl, 0);
  const gstTotal = money(derivedGst > 0.009 ? derivedGst : storedGst);
  const advTotal = money(sumLineField(lines, "AdvanceTax"));
  const diBspass = money(sumLineField(lines, "diBspass"));
  const rToffer = money(sumLineField(lines, "RToffer"));
  const wToffer = money(sumLineField(lines, "WToffer"));
  const rpDrive = money(sumLineField(lines, "RpDrive"));
  const wholesaleDeal = money(sumLineField(lines, "WHOLESALEDEAL"));
  const special = money(sumLineField(lines, "SPECIALDISCOUNT"));
  const trade = money(sumLineField(lines, "TradeOffer"));
  const headerTts = money(invoice?.TTS);
  const ttsTotal = money(trade + headerTts);
  const linesNet = money(sumLineField(lines, "netAmunt"));
  const savedTotal = money(invoice?.TotalAmount);
  const offersTotal = money(
    diBspass + rToffer + wToffer + rpDrive + wholesaleDeal + special + ttsTotal,
  );
  const net = money(
    savedTotal > 0
      ? savedTotal
      : linesNet > 0
        ? linesNet
        : Math.max(
            (grossTotal > 0 ? grossTotal : excl + gstTotal) -
              offersTotal +
              advTotal,
            0,
          ),
  );

  const discountRows = [
    { amount: diBspass, account: distributorDiscount },
    { amount: rToffer, account: retailTradeOffers },
    { amount: wToffer, account: wholeSaleTradeOffers },
    { amount: rpDrive, account: retailPowerDrive },
    { amount: wholesaleDeal, account: wholeSaleDeal },
    { amount: special, account: specialDiscount },
    { amount: ttsTotal, account: tts },
  ];

  const missing = [];
  if (!customers.id) missing.push(customers.missing);
  if (!salesRevenue.id) missing.push(salesRevenue.missing);
  if (gstTotal > 0 && !gst.id) missing.push(gst.missing);
  if (advTotal > 0 && !advanceTaxAcc.id) missing.push(advanceTaxAcc.missing);
  discountRows.forEach((row) => {
    if (row.amount > 0 && !row.account.id) missing.push(row.account.missing);
  });
  assertAdminAccountsPresent(admin, missing);

  const salesCredit = money(Math.max(excl, 0));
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

  let totalDebit = money(rows.reduce((sum, row) => sum + money(row.Debit), 0));
  let totalCredit = money(
    rows.reduce((sum, row) => sum + money(row.Credit), 0),
  );
  const imbalance = money(totalDebit - totalCredit);
  if (Math.abs(imbalance) > 0.01) {
    const gstRow = rows.find(
      (row) => String(row.Account) === String(gst.id) && money(row.Credit) > 0,
    );
    const salesRow = rows.find(
      (row) =>
        String(row.Account) === String(salesRevenue.id) &&
        money(row.Credit) > 0,
    );
    const adjustRow = gstRow || salesRow;
    if (adjustRow) {
      adjustRow.Credit = money(Math.max(0, money(adjustRow.Credit) + imbalance));
      totalDebit = money(rows.reduce((sum, row) => sum + money(row.Debit), 0));
      totalCredit = money(
        rows.reduce((sum, row) => sum + money(row.Credit), 0),
      );
    }
  }

  assertVoucherLinesHaveAccounts(rows);

  if (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) > 0.01) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.distributorSaleInvoiceVoucherBalanceInvalid,
    );
  }

  return {
    VoucharData: rows,
    VoucherMainAccount: customers.id,
    TotalDebit: String(totalDebit),
    TotalCredit: String(totalCredit),
    Remarks: `Sales Invoice ${invoice.SalesInvoice || ""}`.trim(),
  };
};
