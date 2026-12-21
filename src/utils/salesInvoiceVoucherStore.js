import mongoose from "mongoose";
import { DistrbutorInvoice } from "../modules/distributor/saleInvoice/saleInvoice.model.js";
import { InvoiceOpening } from "../modules/setups/openings/invoiceOpening/invoiceOpening.model.js";
import { SalesInvoice } from "../modules/transactions/saleInvoice/salesInvoice.model.js";
import {
  CUSTOMER_CHEQUE_COLLECTIONS,
  isAdvanceOrUnrealized,
  rawInvoiceKeyOf,
} from "./customerChequeLifecycle.js";
import { invoiceRefOf } from "./knockoff.js";
import { idHex, toObjectId } from "./objectId.js";

const text = (value) => String(value ?? "").trim();

/** Match numeric invoice codes with/without leading zeros. Keep SalesFlowRef exact. */
const refVariants = (ref) => {
  const raw = text(ref);
  if (!raw) return [];
  if (/[a-zA-Z]/.test(raw)) return [raw];
  const digits = raw.replace(/\D/g, "");
  const values = new Set([raw]);
  if (digits) {
    values.add(digits);
    values.add(digits.replace(/^0+/, "") || "0");
    values.add(digits.padStart(6, "0"));
  }
  return [...values];
};

const storeIdOf = (value) => idHex(value) || "";

const isChequeClearVoucher = (voucher) => {
  const type = text(voucher?.Type).toLowerCase();
  const remarks = text(voucher?.Remarks).toLowerCase();
  return type === "cheque" || remarks.includes("customer cheque clear");
};

const findSalesInvoiceStore = async (refs, session) => {
  const query = SalesInvoice.findOne({
    $or: [
      { SalesFlowRef: mongoose.trusted({ $in: refs }) },
      { SalesInvoice: mongoose.trusted({ $in: refs }) },
    ],
  }).select("Store");
  if (session) query.session(session);
  const invoice = await query.lean();
  return storeIdOf(invoice?.Store);
};

const findDistributorInvoiceStore = async (refs, session) => {
  const query = DistrbutorInvoice.findOne({
    $or: [
      { DitributorInvoiceCode: mongoose.trusted({ $in: refs }) },
      { DcNumber: mongoose.trusted({ $in: refs }) },
    ],
  }).select("Store");
  if (session) query.session(session);
  const invoice = await query.lean();
  return storeIdOf(invoice?.Store);
};

const findOpeningInvoiceStore = async (refs, session) => {
  const query = InvoiceOpening.findOne({
    softDelete: mongoose.trusted({ $ne: true }),
    "InvoiceData.Invoice": mongoose.trusted({ $in: refs }),
  }).select("InvoiceData");
  if (session) query.session(session);
  const opening = await query.lean();
  const wanted = new Set(refs);
  const line = (opening?.InvoiceData || []).find((row) =>
    wanted.has(text(row?.Invoice)),
  );
  return storeIdOf(line?.Store);
};

/** Store id of the sales / distributor / opening invoice for this ref. */
export const storeIdFromInvoiceRef = async (ref, session, cache = new Map()) => {
  const key = text(ref);
  if (!key || isAdvanceOrUnrealized(key)) return "";
  if (cache.has(key)) return cache.get(key);

  const refs = refVariants(key);
  const storeId =
    (await findSalesInvoiceStore(refs, session)) ||
    (await findDistributorInvoiceStore(refs, session)) ||
    (await findOpeningInvoiceStore(refs, session));
  cache.set(key, storeId);
  return storeId;
};

const uniqueStoreIds = (values) => [
  ...new Set((values || []).map(storeIdOf).filter(Boolean)),
];

/** Invoice ref on receipt lines: Ref first, then legacy ClientRef2. */
const invoiceRefFromLine = (line) => {
  const fromInvoice = invoiceRefOf(line);
  if (fromInvoice) return fromInvoice;
  const clientRef = text(line?.ClientRef2);
  if (!clientRef || isAdvanceOrUnrealized(clientRef)) return "";
  return clientRef;
};

/**
 * Stamp SI store onto knock-off lines. When every invoice shares one store,
 * copy it onto the cash/bank debit line as well.
 */
export const stampSalesInvoiceStoreOnLines = async (lines, session) => {
  const rows = Array.isArray(lines) ? lines : [];
  const cache = new Map();
  const stamped = [];

  for (const line of rows) {
    if (!line || typeof line !== "object") continue;
    const ref = invoiceRefFromLine(line);
    if (!ref) continue;
    const storeId = await storeIdFromInvoiceRef(ref, session, cache);
    if (!storeId) continue;
    line.store = toObjectId(storeId) || storeId;
    stamped.push(storeId);
  }

  const unique = uniqueStoreIds(stamped);
  if (unique.length === 1) {
    const storeId = toObjectId(unique[0]) || unique[0];
    for (const line of rows) {
      if (line && typeof line === "object") line.store = storeId;
    }
  }
  return rows;
};

const findChequeByCode = async (code, session) => {
  const key = text(code);
  if (!key) return null;
  const db = mongoose.connection.db;
  if (!db) return null;
  const match = { $or: [{ Code1: key }, { code: key }] };
  for (const name of CUSTOMER_CHEQUE_COLLECTIONS) {
    const raw = await db
      .collection(name)
      .findOne(match, session ? { session } : {});
    if (raw) return raw;
  }
  return null;
};

const chequeInvoiceRows = (cheque) => {
  const table = Array.isArray(cheque?.table) ? cheque.table : [];
  if (table.length) return table;
  const grouped = Array.isArray(cheque?.grouped) ? cheque.grouped : [];
  return grouped.flatMap((group) =>
    Array.isArray(group?.items) ? group.items : [],
  );
};

/** Unique SI stores on a customer cheque, plus the cheque header store. */
export const storeIdsFromCustomerCheque = async (cheque, session) => {
  if (!cheque) return [];
  const cache = new Map();
  const stores = [];
  for (const row of chequeInvoiceRows(cheque)) {
    const invoice = rawInvoiceKeyOf(row);
    if (!invoice || isAdvanceOrUnrealized(invoice)) continue;
    const fromInvoice = await storeIdFromInvoiceRef(invoice, session, cache);
    const storeId = fromInvoice || storeIdOf(row?.Store);
    if (storeId) stores.push(storeId);
  }
  const header = storeIdOf(cheque.Store);
  if (header) stores.push(header);
  return uniqueStoreIds(stores);
};

export const storeIdFromCustomerCheque = async (cheque, session) => {
  const stores = await storeIdsFromCustomerCheque(cheque, session);
  return stores.length === 1 ? stores[0] : stores[0] || "";
};

const storeIdFromChequeVoucher = async (voucher, session) => {
  const cheque = await findChequeByCode(voucher?.Ref, session);
  if (!cheque) return storeIdOf(voucher?.Store);
  return storeIdFromCustomerCheque(cheque, session);
};

const storeIdFromSalesVoucherRef = async (voucher, session) => {
  const type = text(voucher?.VoucherType).toUpperCase();
  if (type !== "SL" && type !== "SR") return "";
  const ref = text(voucher?.Ref || voucher?.VoucherNumber).replace(/^(SL|SR)/i, "");
  return storeIdFromInvoiceRef(ref, session);
};

/**
 * Fill voucher line stores from the related sales invoice so Department
 * shows the invoice store instead of Head Office.
 */
export const fillVoucherLinesWithSalesInvoiceStore = async (voucher, session) => {
  if (!voucher || !Array.isArray(voucher.VoucharData)) return voucher;

  if (isChequeClearVoucher(voucher)) {
    const storeId = await storeIdFromChequeVoucher(voucher, session);
    if (storeId) {
      const oid = toObjectId(storeId) || storeId;
      for (const line of voucher.VoucharData) {
        if (line && typeof line === "object") line.store = oid;
      }
    }
    return voucher;
  }

  const type = text(voucher.VoucherType).toUpperCase();
  if (type === "CR" || type === "BR" || type === "PRC") {
    await stampSalesInvoiceStoreOnLines(voucher.VoucharData, session);
    return voucher;
  }

  if (type === "SL") {
    const missing = voucher.VoucharData.some((line) => !storeIdOf(line?.store));
    if (missing) {
      const storeId = await storeIdFromSalesVoucherRef(voucher, session);
      if (storeId) {
        const oid = toObjectId(storeId) || storeId;
        for (const line of voucher.VoucharData) {
          if (line && typeof line === "object" && !storeIdOf(line.store)) {
            line.store = oid;
          }
        }
      }
    }
  }

  return voucher;
};

export const fillPaymentReceiptStoresFromSalesInvoice = async (
  receipt,
  session,
) => {
  if (!receipt || !Array.isArray(receipt.ReciptData)) return receipt;
  await stampSalesInvoiceStoreOnLines(receipt.ReciptData, session);
  return receipt;
};
