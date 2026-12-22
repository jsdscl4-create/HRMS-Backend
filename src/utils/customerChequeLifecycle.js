import mongoose from "mongoose";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { InvoiceOpening } from "../modules/setups/openings/invoiceOpening/invoiceOpening.model.js";
import { SalesInvoice } from "../modules/transactions/saleInvoice/salesInvoice.model.js";
import { money } from "./number.js";
import { idMatchList, toObjectId } from "./objectId.js";

/** JS-ERP typo collection is the live source of truth on this DB. */
export const CUSTOMER_CHEQUE_COLLECTIONS = [
  "customerchqreciveds",
  "customerchqreceiveds",
];

export const CUSTOMER_CHEQUE_WRITE_COLLECTION = "customerchqreciveds";

const UNUSED_EXCLUDED = new Set([
  "bounce",
  "realize",
  "reject",
  "rejected",
  "clear",
  "returntocustomer",
  "return to customer",
]);

const text = (value) => String(value ?? "").trim();

export const chequeStatusKey = (value) =>
  text(value).toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");

export const normalizeChequeWorkflowStatus = (value) => {
  const raw = text(value);
  if (!raw || raw === "false" || raw === "true") return raw === "true" ? "Clear" : "Pending";
  const key = chequeStatusKey(raw).replace(/\s+/g, "");
  if (key === "bonce") return "Bounce";
  if (key === "reject" || key === "rejected") return "Rejected";
  if (key === "returntocustomer") return "Return To Customer";
  if (key === "pending") return "Pending";
  if (key === "received") return "Received";
  if (key === "deposit") return "Deposit";
  if (key === "bounce") return "Bounce";
  if (key === "clear") return "Clear";
  if (key === "realize") return "Realize";
  return raw;
};

export const isUnusedChequeStatus = (status) => {
  const key = chequeStatusKey(status);
  if (!key) return true;
  const compact = key.replace(/\s+/g, "");
  return !UNUSED_EXCLUDED.has(key) && !UNUSED_EXCLUDED.has(compact);
};

export const isAdvanceOrUnrealized = (value) => {
  const key = text(value).toLowerCase().replace(/\s+/g, "");
  return (
    key === "advance" ||
    key === "unrealize" ||
    key === "unrealized" ||
    key === "unrealised"
  );
};

export const lineTypeOf = (row) => text(row?.Type || row?.type);

export const rawInvoiceKeyOf = (row) =>
  text(
    row?.Invoice ??
      row?.invoice ??
      row?.SalesInvoice ??
      row?.SalesFlowRef ??
      "",
  );

export const chequeBankNameOf = (row) =>
  text(row?.BankName ?? row?.Bank ?? row?.bankName ?? row?.bank);

export const itemStatusOf = (item, group) =>
  text(item?.status || item?.staus || group?.status || "Pending") || "Pending";

export const isClearedStatus = (status) => {
  const key = chequeStatusKey(status).replace(/\s+/g, "");
  return key === "clear" || key === "realize";
};

export const isRollbackStatus = (status) => {
  const key = chequeStatusKey(normalizeChequeWorkflowStatus(status)).replace(
    /\s+/g,
    "",
  );
  return key === "rejected" || key === "returntocustomer" || key === "bounce";
};

/** Knockoff-on-add docs already moved RecivedAmount when the cheque was saved. */
export const chequeUsedKnockoffOnAdd = (doc, collectionName) => {
  if (doc?.remainingCutApplied === true) return false;
  if (doc?.knockoffOnAdd === true) return true;
  return (
    collectionName === "customerchqreceiveds" &&
    doc?.remainingCutApplied !== true &&
    (doc?.knockoffReversed !== undefined || Array.isArray(doc?.invoiceArray))
  );
};

const db = () => mongoose.connection.db;

export const loadCustomerChequeDocs = async (projection = null) => {
  const docs = [];
  for (const name of CUSTOMER_CHEQUE_COLLECTIONS) {
    let cursor = db().collection(name).find({});
    if (projection) cursor = cursor.project(projection);
    const rows = await cursor.toArray();
    for (const row of rows) docs.push({ ...row, _collection: name });
  }
  return docs;
};

export const flattenUnusedChequeLines = (docs = []) => {
  const lines = [];
  for (const doc of docs) {
    const groups = Array.isArray(doc.grouped)
      ? doc.grouped
      : doc.grouped
        ? [doc.grouped]
        : [];
    const sourceGroups = groups.length
      ? groups
      : [
          {
            chq: "",
            status: doc.status,
            items: Array.isArray(doc.table) ? doc.table : [],
          },
        ];

    for (const group of sourceGroups) {
      if (group?.knockoffReversed === true) continue;
      const items = Array.isArray(group.items)
        ? group.items
        : group.items
          ? [group.items]
          : [];
      for (const item of items) {
        const status = itemStatusOf(item, group);
        if (!isUnusedChequeStatus(status) || !isUnusedChequeStatus(group.status)) {
          continue;
        }
        if (!isUnusedChequeStatus(item.staus) || !isUnusedChequeStatus(item.status)) {
          continue;
        }
        lines.push({
          ...item,
          Invoice: text(item.Invoice || item.invoice),
          Amount: money(item.Amount),
          chq: text(item.chq || group.chq),
          RealizeDate: text(item.RealizeDate),
          Customer: doc.Customer,
          id: doc._id,
          Code1: text(doc.Code1 || doc.code),
          ChqDate: text(doc.ChqDate),
          status,
          staus: status,
          Type: lineTypeOf(item),
          BankName: chequeBankNameOf(item),
          collection: doc._collection || "",
        });
      }
    }
  }
  return lines;
};

const chequeInvoiceKeysOf = (docs = []) => {
  const keys = [];
  const collect = (row) => {
    const key = text(row?.Invoice || row?.invoice);
    if (key) keys.push(key);
  };
  for (const doc of docs) {
    (doc?.table || []).forEach(collect);
    for (const group of doc?.grouped || []) {
      const items = Array.isArray(group?.items)
        ? group.items
        : group?.items
          ? [group.items]
          : [];
      items.forEach(collect);
    }
  }
  return keys;
};

/** SalesFlowRef for display. Stored Invoice stays the SalesInvoice number. */
export const salesFlowRefMapForInvoices = async (invoices = []) => {
  const keys = [
    ...new Set(
      invoices
        .map(text)
        .filter((key) => key && !isAdvanceOrUnrealized(key)),
    ),
  ];
  const map = new Map();
  if (!keys.length) return map;

  const rows = await SalesInvoice.find({
    $or: [{ SalesInvoice: { $in: keys } }, { SalesFlowRef: { $in: keys } }],
  })
    .select("SalesInvoice SalesFlowRef")
    .lean();

  for (const row of rows) {
    const number = text(row.SalesInvoice);
    const ref = text(row.SalesFlowRef) || number;
    if (!ref) continue;
    if (number) map.set(number, ref);
    if (text(row.SalesFlowRef)) map.set(text(row.SalesFlowRef), ref);
  }
  return map;
};

const stampSalesFlowRef = (row, map) => {
  if (!row || typeof row !== "object") return row;
  const invoice = text(row.Invoice || row.invoice);
  if (!invoice) return row;
  return {
    ...row,
    SalesFlowRef: map.get(invoice) || invoice,
  };
};

export const attachSalesFlowRefToChequeDocs = async (docs = []) => {
  const list = Array.isArray(docs) ? docs : [];
  if (!list.length) return list;
  const map = await salesFlowRefMapForInvoices(chequeInvoiceKeysOf(list));
  return list.map((doc) => ({
    ...doc,
    table: Array.isArray(doc.table)
      ? doc.table.map((row) => stampSalesFlowRef(row, map))
      : doc.table,
    grouped: Array.isArray(doc.grouped)
      ? doc.grouped.map((group) => ({
          ...group,
          items: Array.isArray(group.items)
            ? group.items.map((row) => stampSalesFlowRef(row, map))
            : group.items
              ? stampSalesFlowRef(group.items, map)
              : group.items,
        }))
      : doc.grouped,
  }));
};

export const attachSalesFlowRefToChequeLines = async (lines = []) => {
  const list = Array.isArray(lines) ? lines : [];
  if (!list.length) return list;
  const map = await salesFlowRefMapForInvoices(
    list.map((row) => row?.Invoice || row?.invoice),
  );
  return list.map((row) => stampSalesFlowRef(row, map));
};

export const unusedChequeLines = async () =>
  attachSalesFlowRefToChequeLines(
    flattenUnusedChequeLines(
      await loadCustomerChequeDocs({
        grouped: 1,
        table: 1,
        Customer: 1,
        code: 1,
        Code1: 1,
        ChqDate: 1,
        status: 1,
      }),
    ),
  );

export const unusedChequeAmountByInvoice = (lines = []) => {
  const map = {};
  for (const item of lines) {
    const inv = text(item.Invoice);
    if (!inv || isAdvanceOrUnrealized(inv)) continue;
    map[inv] = money((map[inv] || 0) + money(item.Amount));
  }
  return map;
};

export const unusedChequesForInvoice = (lines, keys = []) => {
  const wanted = new Set(keys.map(text).filter(Boolean));
  if (!wanted.size) return [];
  return lines.filter((line) => wanted.has(text(line.Invoice)));
};

const openingRemainingOf = (line) => {
  const raw = line?.RemaingAmount ?? line?.RemainingAmount ?? line?.Remaining;
  if (raw != null && raw !== "") return money(raw);
  return money(money(line?.Amount ?? line?.TotalAmount) - money(line?.RecivedAmount));
};

const salesRemainingOf = (invoice) => {
  if (invoice?.RemainingAmount != null && invoice.RemainingAmount !== "") {
    return money(invoice.RemainingAmount);
  }
  return money(
    Math.max(money(invoice?.TotalAmount) - money(invoice?.RecivedAmount), 0),
  );
};

export const findSalesInvoiceByRefOrNo = async (refOrNo, session) => {
  const key = text(refOrNo);
  if (!key) return null;
  const query = SalesInvoice.findOne({
    $or: [{ SalesFlowRef: key }, { SalesInvoice: key }],
  });
  if (session) query.session(session);
  return query;
};

export const findOpeningInvoiceLine = async (invoiceNo, session) => {
  const key = text(invoiceNo);
  if (!key) return null;
  const query = InvoiceOpening.findOne({
    softDelete: mongoose.trusted({ $ne: true }),
    "InvoiceData.Invoice": key,
  });
  if (session) query.session(session);
  const opening = await query;
  if (!opening) return null;
  const line = (opening.InvoiceData || []).find(
    (row) => text(row?.Invoice || row?.invoice) === key,
  );
  if (!line) return null;
  return { opening, line };
};

/**
 * Resolve FE key to the invoice number that must be stored on the cheque row.
 * Sales rows always persist SalesInvoice, never SalesFlowRef.
 */
export const resolveChequeInvoiceTarget = async (rawKey, type, session) => {
  const key = text(rawKey);
  if (!key) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.customerChequeSalesInvoiceUnresolved,
    );
  }
  if (isAdvanceOrUnrealized(key)) {
    return { kind: "skip", invoice: key === "Unrealize" ? "UnRealized" : key };
  }

  const kind = text(type).toLowerCase();
  if (kind === "opening") {
    const found = await findOpeningInvoiceLine(key, session);
    if (!found) {
      return { kind: "missing", invoice: key, remaining: 0 };
    }
    return {
      kind: "opening",
      invoice: text(found.line.Invoice || key),
      remaining: openingRemainingOf(found.line),
      opening: found.opening,
      line: found.line,
    };
  }

  const sales = await findSalesInvoiceByRefOrNo(key, session);
  if (sales?.SalesInvoice) {
    return {
      kind: "sales",
      invoice: text(sales.SalesInvoice),
      remaining: salesRemainingOf(sales),
      sales,
    };
  }

  const opening = await findOpeningInvoiceLine(key, session);
  if (opening) {
    return {
      kind: "opening",
      invoice: text(opening.line.Invoice || key),
      remaining: openingRemainingOf(opening.line),
      opening: opening.opening,
      line: opening.line,
    };
  }

  return { kind: "missing", invoice: key, remaining: 0 };
};

const saveOpeningLine = async (opening, invoiceNo, patch, session) => {
  const invoiceData = (opening.InvoiceData || []).map(
    (row) => row.toObject?.() || { ...row },
  );
  const idx = invoiceData.findIndex(
    (row) => text(row?.Invoice || row?.invoice) === text(invoiceNo),
  );
  if (idx < 0) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      `${labels.knockoffInvoiceNotFound || "Invoice not found"}: ${invoiceNo}`,
    );
  }
  invoiceData[idx] = { ...invoiceData[idx], ...patch };
  await InvoiceOpening.updateOne(
    { _id: opening._id },
    { $set: { InvoiceData: invoiceData } },
    { session },
  );
};

/** Daily Sales reads nested Chq rows: [[{ Type, Amount, ChqNumber }]]. */
const chequePaymentDetailEntry = (amount, chqNumber) => [
  {
    Type: "Chq",
    Amount: money(amount),
    ChqNumber: text(chqNumber),
  },
];

const chequePaymentDetailMatches = (entry, chqNumber) => {
  const items = Array.isArray(entry) ? entry : [entry];
  return items.some((item) => {
    if (!item || typeof item !== "object") return false;
    const type = text(item.Type ?? item.type);
    if (type !== "Chq") return false;
    if (!chqNumber) return true;
    return text(item.ChqNumber) === chqNumber;
  });
};

const removeChequePaymentDetail = (details, chqNumber) => {
  const list = Array.isArray(details) ? [...details] : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (!chequePaymentDetailMatches(list[i], text(chqNumber))) continue;
    list.splice(i, 1);
    break;
  }
  return list;
};

export const cutChequeRemaining = async (target, amount, meta, session) => {
  const pay = money(amount);
  if (target.kind === "skip") return;
  if (target.kind === "opening") {
    const remaining = openingRemainingOf(target.line);
    const next = money(remaining - pay);
    await saveOpeningLine(
      target.opening,
      target.invoice,
      {
        RemaingAmount: next,
        ...(target.line.RemainingAmount != null ? { RemainingAmount: next } : {}),
        ...(next <= 0 ? { status: "Closed" } : {}),
      },
      session,
    );
    return;
  }

  const sales = target.sales;
  const remaining = salesRemainingOf(sales);
  const next = money(remaining - pay);
  const paymentDetail = Array.isArray(sales.PaymentDetail)
    ? [...sales.PaymentDetail]
    : [];
  paymentDetail.push(chequePaymentDetailEntry(pay, meta?.ChqNumber));
  await SalesInvoice.updateOne(
    { _id: sales._id },
    { $set: { RemainingAmount: next, PaymentDetail: paymentDetail } },
    { session },
  );
};

export const restoreChequeRemaining = async (
  target,
  amount,
  session,
  chqNumber = "",
) => {
  const pay = money(amount);
  if (target.kind === "skip") return;
  if (target.kind === "opening") {
    const remaining = openingRemainingOf(target.line);
    const next = money(remaining + pay);
    await saveOpeningLine(
      target.opening,
      target.invoice,
      {
        RemaingAmount: next,
        ...(target.line.RemainingAmount != null ? { RemainingAmount: next } : {}),
        ...(next > 0 ? { status: "Open" } : {}),
      },
      session,
    );
    return;
  }

  const sales = target.sales;
  const remaining = salesRemainingOf(sales);
  await SalesInvoice.updateOne(
    { _id: sales._id },
    {
      $set: {
        RemainingAmount: money(remaining + pay),
        PaymentDetail: removeChequePaymentDetail(sales.PaymentDetail, chqNumber),
      },
    },
    { session },
  );
};

export const addChequeReceivedAmount = async (target, amount, session) => {
  const pay = money(amount);
  if (target.kind === "skip" || pay === 0) return;
  if (target.kind === "opening") {
    const received = money(target.line.RecivedAmount);
    await saveOpeningLine(
      target.opening,
      target.invoice,
      { RecivedAmount: money(received + pay) },
      session,
    );
    return;
  }
  const received = money(target.sales.RecivedAmount);
  await SalesInvoice.updateOne(
    { _id: target.sales._id },
    { $set: { RecivedAmount: money(received + pay) } },
    { session },
  );
};

export const subtractChequeReceivedAmount = async (target, amount, session) => {
  const pay = money(amount);
  if (target.kind === "skip" || pay === 0) return;
  if (target.kind === "opening") {
    const received = money(target.line.RecivedAmount);
    await saveOpeningLine(
      target.opening,
      target.invoice,
      { RecivedAmount: money(Math.max(received - pay, 0)) },
      session,
    );
    return;
  }
  const received = money(target.sales.RecivedAmount);
  await SalesInvoice.updateOne(
    { _id: target.sales._id },
    { $set: { RecivedAmount: money(Math.max(received - pay, 0)) } },
    { session },
  );
};

export const reloadChequeTarget = async (target, session) => {
  if (!target || target.kind === "skip" || target.kind === "missing") return target;
  return resolveChequeInvoiceTarget(target.invoice, target.kind === "opening" ? "Opening" : "", session);
};

export const validateChequeInvoiceAmounts = async (rows, session) => {
  const invalidInvoices = [];
  const resolved = [];
  const pendingCut = new Map();

  for (const row of rows) {
    const invoiceKey = rawInvoiceKeyOf(row);
    const amount = money(row?.Amount ?? row?.amount);
    const type = lineTypeOf(row);
    if (!invoiceKey || amount <= 0) {
      invalidInvoices.push({
        invoice: invoiceKey,
        Amount: amount,
        reason: "Invoice and amount are required",
      });
      continue;
    }
    const target = await resolveChequeInvoiceTarget(invoiceKey, type, session);
    if (target.kind === "skip") {
      resolved.push({ row, target, amount });
      continue;
    }
    if (target.kind === "missing") {
      invalidInvoices.push({
        invoice: invoiceKey,
        Amount: amount,
        reason: "Invoice not found",
      });
      continue;
    }
    const already = pendingCut.get(target.invoice) || 0;
    const available = money(target.remaining - already);
    if (amount > available + 0.009) {
      invalidInvoices.push({
        invoice: target.invoice,
        Amount: amount,
        remaining: available,
        reason: "Amount exceeds remaining",
      });
      continue;
    }
    pendingCut.set(target.invoice, money(already + amount));
    resolved.push({ row, target, amount });
  }

  if (invalidInvoices.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.customerChequeInvalidInvoices || "Invalid invoices",
      { invalidInvoices },
    );
  }
  return resolved;
};

export const applyResolvedRemainingCuts = async (resolved, meta, session) => {
  for (const entry of resolved) {
    const fresh = await reloadChequeTarget(entry.target, session);
    await cutChequeRemaining(
      fresh,
      entry.amount,
      {
        ...meta,
        ChqNumber: text(entry.row?.chq || entry.row?.ChqNumber),
      },
      session,
    );
  }
};

export const restoreRowsRemaining = async ({
  rows,
  knockoffOnAdd,
  session,
}) => {
  for (const row of rows) {
    const invoiceKey = rawInvoiceKeyOf(row);
    const amount = money(row?.Amount);
    if (!invoiceKey || amount <= 0 || isAdvanceOrUnrealized(invoiceKey)) continue;
    const target = await resolveChequeInvoiceTarget(
      invoiceKey,
      lineTypeOf(row),
      session,
    );
    if (target.kind === "missing" || target.kind === "skip") continue;
    await restoreChequeRemaining(
      target,
      amount,
      session,
      text(row?.chq || row?.ChqNumber),
    );
    if (knockoffOnAdd || isClearedStatus(itemStatusOf(row))) {
      const fresh = await reloadChequeTarget(target, session);
      await subtractChequeReceivedAmount(fresh, amount, session);
    }
  }
};

export const findChequeDocById = async (id) => {
  const oid = toObjectId(id);
  const match = oid ? { _id: oid } : { _id: id };
  for (const name of CUSTOMER_CHEQUE_COLLECTIONS) {
    const raw = await db().collection(name).findOne(match);
    if (raw) return { raw, collection: name };
  }
  return null;
};

export const maxCustomerChequeCode = async () => {
  let best = "";
  let bestNum = 0;
  for (const name of CUSTOMER_CHEQUE_COLLECTIONS) {
    const rows = await db()
      .collection(name)
      .find({}, { projection: { code: 1, Code1: 1 } })
      .toArray();
    for (const row of rows) {
      const code = text(row.Code1 || row.code);
      const digits = code.replace(/\D/g, "");
      const num = Number(digits) || 0;
      if (num > bestNum || (num === bestNum && digits.length > best.replace(/\D/g, "").length)) {
        bestNum = num;
        best = digits || code;
      }
    }
  }
  return best || null;
};

export const customerMatchIds = (customerId) => idMatchList([customerId]);
