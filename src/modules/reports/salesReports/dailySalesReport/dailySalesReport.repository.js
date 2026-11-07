import mongoose from "mongoose";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { toObjectId } from "../../../../utils/objectId.js";

const asNum = (value) => {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : 0;
};


const oidCache = () => {
  const cache = new Map();
  return (v) => {
    const key = String(v ?? "").trim();
    if (!key) return null;
    if (!cache.has(key)) cache.set(key, toObjectId(key) || null);
    return cache.get(key);
  };
};

const loadByIds = async (db, collectionName, ids, projection) => {
  if (!ids.size) return new Map();
  let docs = [];
  try {
    docs = await db
      .collection(collectionName)
      .find({ _id: { $in: [...ids.values()] } }, { projection })
      .toArray();
  } catch {
    docs = [];
  }
  return new Map(docs.map((doc) => [String(doc._id), doc]));
};

const storeMatch = (stores = []) => {
  const values = [];
  for (const store of stores) {
    const text = String(store || "").trim();
    if (!text) continue;
    values.push(text);
    const objectId = toObjectId(text);
    if (objectId) values.push(objectId);
  }
  if (!values.length) return null;
  return { Store: { $in: values } };
};

const bookerMatch = (orderBooker) => {
  const text = String(orderBooker || "").trim();
  if (!text) return null;
  const objectId = toObjectId(text);
  return { OrderBooker: objectId ? { $in: [text, objectId] } : text };
};

const PROJECTION = {
  SalesInvoice: 1,
  SalesFlowRef: 1,
  SalesInvoiceDate: 1,
  Client: 1,
  OrderBooker: 1,
  Store: 1,
  TotalAmount: 1,
  RecivedAmount: 1,
  RemainingAmount: 1,
  Shortage: 1,
  PaymentDetail: 1,
};

/** Legacy rows nest cheque lines as `[ { Type: "Chq", Amount, ChqNumber } ]`. */
const flattenPaymentDetails = (details = []) => {
  const out = [];
  for (let i = 0; i < details.length; i++) {
    const item = details[i];
    if (item == null) continue;
    if (Array.isArray(item)) {
      for (let j = 0; j < item.length; j++) {
        const nested = item[j];
        if (nested && typeof nested === "object" && !Array.isArray(nested)) {
          out.push(nested);
        }
      }
      continue;
    }
    if (typeof item === "object") out.push(item);
  }
  return out;
};

const paymentTypeOf = (item = {}) => {
  const raw = item.type ?? item.Type ?? item.VoucherType ?? "";
  if (Array.isArray(raw)) return String(raw[0] ?? "").trim().toLowerCase();
  return String(raw ?? "").trim().toLowerCase();
};

const paymentAmountOf = (item = {}) => {
  const raw = item.Amount ?? item.amount ?? item.ChqAmount ?? item.chqAmount;
  if (Array.isArray(raw)) return asNum(raw[0]);
  return asNum(raw);
};

const paymentChequeNoOf = (item = {}) => {
  const raw =
    item.ChqNumber ?? item.chqNumber ?? item.chq ?? item.VoucherNumber ?? "";
  if (Array.isArray(raw)) return String(raw[0] ?? "").trim();
  return String(raw ?? "").trim();
};

/**
 * Split invoice PaymentDetail into cash / cheque.
 * Cash lines often include shortage knock-off — caller subtracts Shortage.
 */
const paymentSplit = (details = []) => {
  let cashAmount = 0;
  let chequeAmount = 0;
  let chequeNo = "";
  const items = flattenPaymentDetails(details);
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const type = paymentTypeOf(item);
    const amount = paymentAmountOf(item);
    if (type === "chq" || type === "cheque") {
      // Legacy daily sales keeps the last cheque on the invoice, not the sum.
      chequeAmount = amount;
      const number = paymentChequeNoOf(item);
      if (number) chequeNo = number;
    } else if (type === "cash" || type === "cr") {
      cashAmount += amount;
    }
  }
  return { cashAmount, chequeAmount, chequeNo };
};


export class DailySalesReportRepository {
  async findRows({ startDate, endDate, stores, orderBooker }) {
    const match = {
      SalesInvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
      PostStatus: true,
    };
    Object.assign(match, storeMatch(stores), bookerMatch(orderBooker));

    const docs = await SalesInvoice.collection
      .find(match)
      .project(PROJECTION)
      .toArray();

    return docs.map((doc) => {
      const billAmount = asNum(doc.TotalAmount);
      const shortage = asNum(doc.Shortage);
      const payments = paymentSplit(doc.PaymentDetail || []);
      // Cash PaymentDetail amount includes shortage; report cash excludes it.
      const cashAmount = Math.max(0, payments.cashAmount - shortage);
      const chequeAmount = payments.chequeAmount;
      // Match legacy daily sales: Credit = Bill - Cash - Cheque - Shortage
      // (not RemainingAmount, which reflects later knock-offs outside cash/chq).
      const credit = Math.max(
        0,
        billAmount - cashAmount - chequeAmount - shortage,
      );
      return {
        invoice: doc.SalesInvoice || "",
        salesFlowRef: doc.SalesFlowRef || "",
        date: doc.SalesInvoiceDate || "",
        clientId: doc.Client,
        orderBookerId: doc.OrderBooker,
        storeId: doc.Store,
        billAmount,
        receivedAmount: asNum(doc.RecivedAmount),
        credit,
        shortage,
        chequeNo: payments.chequeNo,
        chequeAmount,
        cashAmount,
      };
    });
  }

  async attachLookups(rows) {
    if (!rows.length) return rows;
    const db = mongoose.connection.db;
    const oid = oidCache();
    const clientIds = new Map();
    const bookerIds = new Map();
    const storeIds = new Map();

    for (const row of rows) {
      row.clientId = oid(row.clientId);
      row.orderBookerId = oid(row.orderBookerId);
      row.storeId = oid(row.storeId);
      if (row.clientId) clientIds.set(String(row.clientId), row.clientId);
      if (row.orderBookerId) {
        bookerIds.set(String(row.orderBookerId), row.orderBookerId);
      }
      if (row.storeId) storeIds.set(String(row.storeId), row.storeId);
    }

    const [clients, bookers, stores] = await Promise.all([
      loadByIds(db, Customer.collection.name, clientIds, {
        code: 1,
        CutomerName: 1,
        SalesFlowRef: 1,
      }),
      loadByIds(db, OrderBooker.collection.name, bookerIds, {
        code: 1,
        OrderBookerName: 1,
        OrderBookerCode: 1,
        name: 1,
      }),
      loadByIds(db, "stores", storeIds, { code: 1, StoreName: 1 }),
    ]);

    for (const row of rows) {
      const client = row.clientId ? clients.get(String(row.clientId)) : null;
      const booker = row.orderBookerId
        ? bookers.get(String(row.orderBookerId))
        : null;
      const store = row.storeId ? stores.get(String(row.storeId)) : null;
      row.customerCode = client?.SalesFlowRef || client?.code || "";
      row.customerName = client?.CutomerName || "";
      row.orderBookerName =
        booker?.OrderBookerName || booker?.name || "";
      row.orderBookerCode = booker?.code || booker?.OrderBookerCode || "";
      row.department = store?.StoreName || store?.code || "";
      row.storeCode = store?.code || "";
    }
    return rows;
  }
}
