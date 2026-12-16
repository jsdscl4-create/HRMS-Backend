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
  const ttsTotal = money(sumLineField(lines, "TTS"));
  const linesNet = money(sumLineField(lines, "netAmunt"));
  const net = money(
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
            ttsTotal,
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

  if (excl <= 0 && net <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesInvoiceReturnVoucherBalanceInvalid,
    );
  }

  const salesDebit = money(Math.max(excl, 0));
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
  if (net > 0) {
    rows.push({
      Account: customers.id,
      Debit: 0,
      Credit: net,
      ...(storeId ? { store: storeId } : {}),
      ...(clientId ? { Client: clientId } : {}),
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
      labels.salesInvoiceReturnVoucherBalanceInvalid,
    );
  }

  return {
    VoucharData: rows,
    VoucherMainAccount: customers.id,
    TotalDebit: String(totalDebit),
    TotalCredit: String(totalCredit),
    Remarks: `Sales Return ${invoice.SalesReturnNumber || ""}`.trim(),
  };
};
