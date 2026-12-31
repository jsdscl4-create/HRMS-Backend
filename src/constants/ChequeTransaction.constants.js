export const chequeTransactionDefaultLimit = 100;
export const chequeTransactionMaxLimit = 500;
export const chequeTransactionExportBatch = 500;

export const chequeTransactionDateTypes = [
  "ChqDate",
  "RecOrRejectDate",
  "RealizeDate",
  "DepositOrReturn",
];

export const chequeTransactionDateTypeLabels = {
  ChqDate: "Cheque Rcvd Date",
  RecOrRejectDate: "Recived Date",
  RealizeDate: "RealizeDate",
  DepositOrReturn: "Deposit Date",
};

/** Filter values shown in UI (include legacy spellings). */
export const chequeTransactionStatuses = [
  "All",
  "Pending",
  "Received",
  "Reject",
  "Rejected",
  "Deposit",
  "ReturntoCustomer",
  "Return to customer",
  "Return To Customer",
  "Bounce",
  "Clear",
  "Realize",
];

export const chequeTransactionSortFields = [
  "chqDate",
  "recOrRejectDate",
  "realizeDate",
  "depositOrReturnDate",
  "amount",
  "customerName",
  "orderBooker",
  "salesFlowRef",
  "chqNumber",
  "status",
  "storeName",
  "bank",
  "mainBank",
];

export const chequeTransactionCollections = [
  "customerchqreciveds",
  "customerchqreceiveds",
];

/** Status display/filter normalization. */
export const normalizeChequeStatus = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "Pending";
  const lower = raw.toLowerCase();
  if (lower === "reject" || lower === "rejected") return "Reject";
  if (
    lower === "returntocustomer" ||
    lower === "return to customer" ||
    lower === "return to customer"
  ) {
    return "Return to customer";
  }
  if (lower === "realize") return "Realize";
  if (lower === "clear") return "Clear";
  if (lower === "bounce") return "Bounce";
  if (lower === "deposit") return "Deposit";
  if (lower === "received") return "Received";
  if (lower === "pending") return "Pending";
  return raw;
};

export const statusMatchesFilter = (rowStatus, filterStatus) => {
  if (!filterStatus || filterStatus === "All") return true;
  const left = normalizeChequeStatus(rowStatus).toLowerCase();
  const right = normalizeChequeStatus(filterStatus).toLowerCase();
  if (left === right) return true;
  // Legacy spellings: Reject / Rejected, ReturntoCustomer / "Return to customer"
  if (
    (right === "reject" && left === "rejected") ||
    (right === "rejected" && left === "reject")
  ) {
    return true;
  }
  const stripReturn = (value) => value.replace(/\s+/g, "");
  if (
    stripReturn(left) === "returntocustomer" &&
    stripReturn(right) === "returntocustomer"
  ) {
    return true;
  }
  return false;
};

export const isRealizedStatus = (status) => {
  const value = normalizeChequeStatus(status).toLowerCase();
  return value === "realize" || value === "clear";
};

export const isBouncedStatus = (status) =>
  normalizeChequeStatus(status).toLowerCase() === "bounce";
