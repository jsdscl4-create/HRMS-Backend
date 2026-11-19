export const paymentRealizeDefaultLimit = 100;
export const paymentRealizeMaxLimit = 500;
export const paymentRealizeExportBatch = 500;

export const paymentRealizeHeadOfficeStoreId = "0";

export const paymentRealizeVoucherTypes = [
  "All",
  "Voucher",
  "Pending",
  "Reject",
];

export const paymentRealizeSortFields = [
  "date",
  "voucherNo",
  "Account",
  "Client",
  "refDate",
  "Narration",
  "rawCredit",
  "Status",
  "OrderBooker",
  "City",
  "Store",
];

/** Legacy display labels from raw PaymentRecived.status. */
export const mapPaymentRealizeStatus = (status) => {
  if (status === true || status === "true") return "Voucher";
  if (status === "Reject") return "Reject";
  return "Pending";
};
