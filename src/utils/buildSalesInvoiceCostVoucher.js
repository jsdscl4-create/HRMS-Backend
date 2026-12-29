import {
  assertAdminAccountsPresent,
  assertVoucherLinesHaveAccounts,
  requireAdminAccount,
} from "./assertAdminVoucherAccounts.js";
import { buildVoucherLine } from "../modules/administrative/costing/costing.helpers.js";
import { idHex, productIdFromRow } from "./objectId.js";
import { buildSalesCostVoucherNumber } from "./voucherCode.js";

const lineBoxes = (item) => Number(item?.totalBox) || Number(item?.box) || 0;

/**
 * Cost voucher for a posted sales invoice.
 * Same accounts and rate formula as Costing Create (FG credit, COS debit).
 * Regular sales ignore purchase discount, matching Costing when For Distributor is off.
 */
export const buildSalesInvoiceCostVoucher = (
  invoice,
  admin,
  rateMap = {},
  nameToId = {},
  tpMap = {},
) => {
  const finishedGoods = requireAdminAccount(
    admin,
    "finishedGoods",
    "Finished Goods",
  );
  const costOfSales = requireAdminAccount(
    admin,
    "costOfGoodsSold",
    "Cost of Goods Sold",
  );
  assertAdminAccountsPresent(
    admin,
    [finishedGoods.missing, costOfSales.missing].filter(Boolean),
  );

  const storeId = idHex(invoice?.Store) || invoice?.Store || undefined;
  const lines = Array.isArray(invoice?.SalesData) ? invoice.SalesData : [];
  let totalCost = 0;
  for (const item of lines) {
    const product = productIdFromRow(item) || item?.product;
    const line = buildVoucherLine(
      product,
      lineBoxes(item),
      rateMap,
      invoice?.Store,
      {},
      nameToId,
      tpMap,
    );
    totalCost += line.cost;
  }
  totalCost = Number(Number(totalCost).toFixed(4));

  const rowStore = storeId ? { store: storeId } : {};
  const VoucharData = [
    {
      Account: finishedGoods.id,
      Debit: 0,
      Credit: totalCost,
      ...rowStore,
    },
    {
      Account: costOfSales.id,
      Debit: totalCost,
      Credit: 0,
      ...rowStore,
    },
  ];
  assertVoucherLinesHaveAccounts(VoucharData);

  const invoiceNumber = String(invoice?.SalesInvoice ?? "").trim();
  return {
    VoucherType: "Co",
    VoucherNumber: buildSalesCostVoucherNumber(invoiceNumber),
    VoucherDate: invoice?.SalesInvoiceDate,
    Ref: invoiceNumber,
    status: "Post",
    TotalDebit: totalCost,
    TotalCredit: totalCost,
    Remarks: `Sales Invoice Cost ${invoiceNumber}`.trim(),
    VoucherMainAccount: costOfSales.id,
    VoucharData,
  };
};
