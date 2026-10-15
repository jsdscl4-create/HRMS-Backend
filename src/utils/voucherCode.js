// PR voucher number = "PR" + PurchaseInvoice  e.g. "PR" + "0201" => "PR0201"
export const buildPurchaseVoucherNumber = (purchaseInvoice) =>
  `PR${purchaseInvoice}`;
