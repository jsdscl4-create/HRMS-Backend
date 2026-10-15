import { buildMasterCode } from "./masterCode.js";
import { getNextCode } from "./nextCode.js";

// invoiceCode = 01, 02 ... (vendor ke andar sequence)
// PurchaseInvoice = vendorCode + invoiceCode  e.g. "02" + "01" => "0201"
export const buildPurchaseInvoiceCodes = (vendorCode, lastInvoiceCode) => {
  const invoiceCode = getNextCode(lastInvoiceCode);
  return {
    invoiceCode,
    PurchaseInvoice: buildMasterCode(vendorCode, invoiceCode),
  };
};
