import mongoose from "mongoose";
import { DistrbutorInvoice } from "../modules/distributor/saleInvoice/saleInvoice.model.js";
import { InvoiceOpening } from "../modules/setups/openings/invoiceOpening/invoiceOpening.model.js";
import { PurchaseInvoice } from "../modules/transactions/purchaseInovice/purchaseInvoice.model.js";
import { PurchaseReturn } from "../modules/transactions/purchaseReturn/purchaseReturn.model.js";
import { SalesInvoice } from "../modules/transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../modules/transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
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

const foundStore = (doc, storeValue) =>
  doc ? { found: true, storeId: storeIdOf(storeValue) } : null;

const findSalesInvoiceStore = async (refs, session) => {
  const query = SalesInvoice.findOne({
    $or: [
      { SalesFlowRef: mongoose.trusted({ $in: refs }) },
      { SalesInvoice: mongoose.trusted({ $in: refs }) },
    ],
  }).select("Store");
  if (session) query.session(session);
  const invoice = await query.lean();
  return foundStore(invoice, invoice?.Store);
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
  return foundStore(invoice, invoice?.Store);
};

const findByFieldStore = async (Model, fields, refs, session) => {
  const query = Model.findOne({
    $or: fields.map((field) => ({
      [field]: mongoose.trusted({ $in: refs }),
    })),
  }).select("Store");
  if (session) query.session(session);
  const doc = await query.lean();
  return foundStore(doc, doc?.Store);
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
  return foundStore(line, line?.Store);
};

const missingStore = { found: false, storeId: "" };

/** Invoice found + its Store. Head Office invoices return found with empty storeId. */
export const lookupInvoiceStore = async (ref, session, cache = new Map()) => {
  const key = text(ref);
  if (!key || isAdvanceOrUnrealized(key)) return missingStore;
  if (cache.has(key)) return cache.get(key);

  const refs = refVariants(key);
  const result =
    (await findSalesInvoiceStore(refs, session)) ||
    (await findDistributorInvoiceStore(refs, session)) ||
    (await findOpeningInvoiceStore(refs, session)) ||
    (await findByFieldStore(
      PurchaseInvoice,
      ["PurchaseInvoice", "SalesFlowRef", "invoiceCode"],
      refs,
      session,
    )) ||
    (await findByFieldStore(
      PurchaseReturn,
      ["PurchaseReturn", "SalesFlowRef", "returnCode"],
      refs,
      session,
    )) ||
    (await findByFieldStore(
      SalesInvoiceReturn,
      ["SalesReturnNumber", "SalesFlowRef"],
      refs,
      session,
    )) ||
    missingStore;
  cache.set(key, result);
  return result;
};

/** Store id of the sales / distributor / opening invoice for this ref. */
export const storeIdFromInvoiceRef = async (ref, session, cache = new Map()) => {
  const result = await lookupInvoiceStore(ref, session, cache);
  return result.storeId;
};

const uniqueStoreIds = (values) => [
  ...new Set((values || []).map(storeIdOf).filter(Boolean)),
];

const writeLineStore = (line, storeId) => {
  if (!line || typeof line !== "object") return;
  const oid = storeId ? toObjectId(storeId) || storeId : undefined;
  if (typeof line.set === "function") {
    line.set("store", oid);
    return;
  }
  if (oid) line.store = oid;
  else delete line.store;
};

/** Invoice ref on receipt lines: Ref first, then legacy ClientRef2. */
const invoiceRefFromLine = (line) => {
  const fromInvoice = invoiceRefOf(line);
  if (fromInvoice) return fromInvoice;
  const clientRef = text(line?.ClientRef2);
  if (!clientRef || isAdvanceOrUnrealized(clientRef)) return "";
  return clientRef;
};

/**
 * Stamp invoice store onto knock-off lines. When every found invoice shares
 * one store, copy it onto the cash/bank line as well.
 */
export const stampSalesInvoiceStoreOnLines = async (lines, session) => {
  const rows = Array.isArray(lines) ? lines : [];
  const cache = new Map();
  const stamped = [];

  for (const line of rows) {
    if (!line || typeof line !== "object") continue;
    const ref = invoiceRefFromLine(line);
    if (!ref) continue;
    const lookup = await lookupInvoiceStore(ref, session, cache);
    if (!lookup.found) continue;
    writeLineStore(line, lookup.storeId);
    stamped.push(lookup.storeId);
  }

  const unique = [...new Set(stamped)];
  if (unique.length === 1) {
    for (const line of rows) writeLineStore(line, unique[0]);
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

/** Unique invoice stores on a customer cheque. */
export const storeIdsFromCustomerCheque = async (cheque, session) => {
  const lookup = await lookupChequeInvoiceStores(cheque, session);
  return lookup.storeIds;
};

const lookupChequeInvoiceStores = async (cheque, session) => {
  if (!cheque) return { found: false, storeIds: [] };
  const cache = new Map();
  const stores = [];
  let found = false;
  for (const row of chequeInvoiceRows(cheque)) {
    const invoice = rawInvoiceKeyOf(row);
    if (!invoice || isAdvanceOrUnrealized(invoice)) continue;
    const lookup = await lookupInvoiceStore(invoice, session, cache);
    if (!lookup.found) continue;
    found = true;
    if (lookup.storeId) stores.push(lookup.storeId);
  }
  return { found, storeIds: uniqueStoreIds(stores) };
};

export const storeIdFromCustomerCheque = async (cheque, session) => {
  const stores = await storeIdsFromCustomerCheque(cheque, session);
  return stores.length === 1 ? stores[0] : stores[0] || "";
};

const lookupChequeVoucherStore = async (voucher, session) => {
  const cheque = await findChequeByCode(voucher?.Ref, session);
  if (!cheque) return missingStore;
  const lookup = await lookupChequeInvoiceStores(cheque, session);
  if (!lookup.found) return missingStore;
  return {
    found: true,
    storeId: lookup.storeIds.length === 1 ? lookup.storeIds[0] : lookup.storeIds[0] || "",
  };
};

const sourceInvoiceNumber = (voucher, prefixes) => {
  const ref = text(voucher?.Ref);
  if (ref) return ref;
  const number = text(voucher?.VoucherNumber);
  for (const prefix of prefixes) {
    if (number.toUpperCase().startsWith(prefix.toUpperCase())) {
      return number.slice(prefix.length);
    }
  }
  return number;
};

const applyStoreToAllLines = (voucher, storeId) => {
  for (const line of voucher.VoucharData || []) {
    writeLineStore(line, storeId);
  }
};

const lookupSourceInvoiceStore = async (voucher, session) => {
  const type = text(voucher?.VoucherType);
  if (type === "SL" || type === "Co") {
    const refs = refVariants(sourceInvoiceNumber(voucher, ["SL", "Co"]));
    return (await findSalesInvoiceStore(refs, session)) || missingStore;
  }
  if (type === "SR" || type === "RSO" || type === "CoR") {
    const refs = refVariants(
      sourceInvoiceNumber(voucher, ["SR", "RSO", "CoR"]),
    );
    return (
      (await findByFieldStore(
        SalesInvoiceReturn,
        ["SalesReturnNumber", "SalesFlowRef"],
        refs,
        session,
      )) || missingStore
    );
  }
  if (type === "PR") {
    const refs = refVariants(sourceInvoiceNumber(voucher, ["PR"]));
    return (
      (await findByFieldStore(
        PurchaseInvoice,
        ["PurchaseInvoice", "SalesFlowRef", "invoiceCode"],
        refs,
        session,
      )) || missingStore
    );
  }
  if (type === "Prr") {
    const refs = refVariants(sourceInvoiceNumber(voucher, ["Prr"]));
    return (
      (await findByFieldStore(
        PurchaseReturn,
        ["PurchaseReturn", "SalesFlowRef", "returnCode"],
        refs,
        session,
      )) || missingStore
    );
  }
  if (type === "DSL") {
    const refs = refVariants(sourceInvoiceNumber(voucher, ["DSL"]));
    return (await findDistributorInvoiceStore(refs, session)) || missingStore;
  }
  return missingStore;
};

/**
 * Save voucher line `store` from the related invoice.
 * Invoice store always wins over party / form store.
 */
export const stampVoucherStoresFromInvoice = async (voucher, session) => {
  if (!voucher || !Array.isArray(voucher.VoucharData)) return voucher;

  if (isChequeClearVoucher(voucher)) {
    const lookup = await lookupChequeVoucherStore(voucher, session);
    if (lookup.found) applyStoreToAllLines(voucher, lookup.storeId);
    return voucher;
  }

  const source = await lookupSourceInvoiceStore(voucher, session);
  if (source.found) {
    applyStoreToAllLines(voucher, source.storeId);
    return voucher;
  }

  await stampSalesInvoiceStoreOnLines(voucher.VoucharData, session);
  return voucher;
};

/** Read path alias: Department uses the same invoice store as voucher save. */
export const fillVoucherLinesWithSalesInvoiceStore = stampVoucherStoresFromInvoice;

export const fillPaymentReceiptStoresFromSalesInvoice = async (
  receipt,
  session,
) => {
  if (!receipt || !Array.isArray(receipt.ReciptData)) return receipt;
  await stampSalesInvoiceStoreOnLines(receipt.ReciptData, session);
  return receipt;
};
