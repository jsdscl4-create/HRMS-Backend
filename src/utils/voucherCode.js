// PR voucher number = "PR" + PurchaseInvoice  e.g. "PR" + "0201" => "PR0201"
export const buildPurchaseVoucherNumber = (purchaseInvoice) =>
  `PR${purchaseInvoice}`;

// Prr voucher number = "Prr" + PurchaseReturn  e.g. "Prr" + "01000001" => "Prr01000001"
export const buildPurchaseReturnVoucherNumber = (purchaseReturn) =>
  `Prr${purchaseReturn}`;

// SL voucher number = "SL" + SalesInvoice  e.g. "SL" + "01" => "SL01"
export const buildSalesVoucherNumber = (salesInvoice) =>
  `SL${salesInvoice}`;

// DSL voucher number = "DSL" + DitributorInvoiceCode  e.g. "DSL01"
export const buildDistributorSalesVoucherNumber = (invoiceCode) =>
  `DSL${invoiceCode}`;

// SR voucher number = "SR" + SalesReturnNumber  e.g. "SR" + "01" => "SR01"
export const buildSalesReturnVoucherNumber = (salesReturnNumber) =>
  `SR${salesReturnNumber}`;

// ETI voucher number = "ETI" + TransferCode  e.g. "ETI" + "01" => "ETI01"
export const buildTransferInVoucherNumber = (transferCode) =>
  `ETI${transferCode}`;

// ETO voucher number = "ETO" + TransferCode  e.g. "ETO" + "01" => "ETO01"
export const buildTransferOutVoucherNumber = (transferCode) =>
  `ETO${transferCode}`;

// BP voucher number = "BP" + YYYYMM + 0001  e.g. "BP2026100001"
export const getBankPaymentMonthPrefix = (voucherDate) => {
  const yyyymm = String(voucherDate ?? "")
    .replace(/-/g, "")
    .slice(0, 6);
  return `BP${yyyymm}`;
};

export const getNextBankPaymentVoucherNumber = (voucherDate, lastNumber) => {
  const prefix = getBankPaymentMonthPrefix(voucherDate);
  const lastSeq =
    lastNumber && String(lastNumber).startsWith(prefix)
      ? Number(String(lastNumber).slice(prefix.length)) || 0
      : 0;
  return `${prefix}${String(lastSeq + 1).padStart(4, "0")}`;
};

// CP voucher number = "CP" + YYYYMM + 0001  e.g. "CP2026100001"
export const getCashPaymentMonthPrefix = (voucherDate) => {
  const yyyymm = String(voucherDate ?? "")
    .replace(/-/g, "")
    .slice(0, 6);
  return `CP${yyyymm}`;
};

export const getNextCashPaymentVoucherNumber = (voucherDate, lastNumber) => {
  const prefix = getCashPaymentMonthPrefix(voucherDate);
  const lastSeq =
    lastNumber && String(lastNumber).startsWith(prefix)
      ? Number(String(lastNumber).slice(prefix.length)) || 0
      : 0;
  return `${prefix}${String(lastSeq + 1).padStart(4, "0")}`;
};

const monthKey = (voucherDate) => {
  // Date → UTC Y-M (matches normalized VoucherDate midnight UTC)
  const raw =
    voucherDate instanceof Date
      ? `${voucherDate.getUTCFullYear()}-${String(voucherDate.getUTCMonth() + 1).padStart(2, "0")}`
      : String(voucherDate ?? "");
  return /^\d{4}-\d{2}/.test(raw)
    ? raw.slice(0, 7).replace("-", "")
    : raw.replace(/-/g, "").slice(0, 6);
};

// BR / CR voucher number = type + YYYYMM + 0001  e.g. "BR2026100001", "CR2026100001"
export const getReceiptMonthPrefix = (voucherType, voucherDate) =>
  `${String(voucherType).toUpperCase()}${monthKey(voucherDate)}`;

export const getNextReceiptVoucherNumber = (
  voucherType,
  voucherDate,
  lastNumber,
) => {
  const prefix = getReceiptMonthPrefix(voucherType, voucherDate);
  const lastSeq =
    lastNumber && String(lastNumber).startsWith(prefix)
      ? Number(String(lastNumber).slice(prefix.length)) || 0
      : 0;
  return `${prefix}${String(lastSeq + 1).padStart(4, "0")}`;
};

export const getBankReceiptMonthPrefix = (voucherDate) =>
  getReceiptMonthPrefix("BR", voucherDate);

export const getNextBankReceiptVoucherNumber = (voucherDate, lastNumber) =>
  getNextReceiptVoucherNumber("BR", voucherDate, lastNumber);
