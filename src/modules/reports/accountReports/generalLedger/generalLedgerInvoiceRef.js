/** PR / SL invoice ref helpers (ported from JS-ERP gernalLagerInvoiceRef). */

export const isPrVoucher = (type, voucherNumber = "") => {
  const voucherType = String(type || "").trim().toLowerCase();
  if (voucherType === "pr") return true;
  return String(voucherNumber || "").trim().toLowerCase().startsWith("pr");
};

export const isSlVoucher = (type, voucherNumber = "") => {
  const voucherType = String(type || "").trim().toLowerCase();
  if (voucherType === "sl") return true;
  return String(voucherNumber || "").trim().toLowerCase().startsWith("sl");
};

export const purchaseInvoiceNumberFromVoucher = (voucherNumber = "") => {
  const value = String(voucherNumber || "").trim();
  const lower = value.toLowerCase();
  if (!lower.startsWith("pr") || lower.startsWith("prr")) return "";
  return value.slice(2);
};

export const salesInvoiceNumberFromVoucher = (voucherNumber = "") => {
  const value = String(voucherNumber || "").trim();
  if (!value.toLowerCase().startsWith("sl")) return "";
  return value.slice(2);
};

export const collectPrPurchaseInvoiceNumbers = (rows = []) => {
  const numbers = new Set();
  for (const item of rows) {
    if (!isPrVoucher(item?.VoucherType, item?.VoucherNumber)) continue;
    if (item?.InvoiceRef) continue;
    const invoiceNumber = purchaseInvoiceNumberFromVoucher(item?.VoucherNumber);
    if (invoiceNumber) numbers.add(invoiceNumber);
  }
  return [...numbers];
};

export const collectSlSalesInvoiceNumbers = (rows = []) => {
  const numbers = new Set();
  for (const item of rows) {
    if (!isSlVoucher(item?.VoucherType, item?.VoucherNumber)) continue;
    const invoiceNumber = salesInvoiceNumberFromVoucher(item?.VoucherNumber);
    if (invoiceNumber) numbers.add(invoiceNumber);
  }
  return [...numbers];
};

export const attachPrInvoiceRefs = (rows = [], invoiceRefByPurchaseInvoice = {}) =>
  (rows || []).map((item) => {
    if (!isPrVoucher(item?.VoucherType, item?.VoucherNumber)) return item;
    if (item?.InvoiceRef) return item;
    const invoiceNumber = purchaseInvoiceNumberFromVoucher(item?.VoucherNumber);
    return {
      ...item,
      InvoiceRef: invoiceRefByPurchaseInvoice[invoiceNumber] || "",
    };
  });
