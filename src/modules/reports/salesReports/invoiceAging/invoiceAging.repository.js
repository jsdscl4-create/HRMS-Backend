import mongoose from "mongoose";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { InvoiceOpening } from "../../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { toObjectId } from "../../../../utils/objectId.js";
import { invoiceAgingMinRemaining } from "../../../../constants/InvoiceAging.constants.js";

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

const oidList = (ids = []) => {
  const values = [];
  for (const id of ids) {
    const text = String(id || "").trim();
    if (!text) continue;
    values.push(text);
    const objectId = toObjectId(text);
    if (objectId) values.push(objectId);
  }
  return values;
};

const storeMatch = (stores = []) => {
  const values = oidList(stores);
  if (!values.length) return null;
  return { Store: { $in: values } };
};

const clientMatch = (clients = []) => {
  const values = oidList(clients);
  if (!values.length) return null;
  return { Client: { $in: values } };
};

const hasChequePayment = (details = []) => {
  for (const item of details || []) {
    const rows = Array.isArray(item) ? item : [item];
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const type = String(row.type ?? row.Type ?? row.VoucherType ?? "")
        .trim()
        .toLowerCase();
      if (
        type.includes("chq") ||
        type.includes("cheque") ||
        type.includes("check")
      ) {
        return true;
      }
    }
  }
  return false;
};

/** withRemarks=true → only non-empty Remarks; false → only blank; null/undefined → no filter */
const remarksOk = (remarks, withRemarks) => {
  if (withRemarks == null) return true;
  const text = String(remarks ?? "").trim();
  return withRemarks ? text.length > 0 : text.length === 0;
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

const SALES_PROJECTION = {
  SalesInvoice: 1,
  SalesFlowRef: 1,
  SalesInvoiceDate: 1,
  Client: 1,
  OrderBooker: 1,
  Store: 1,
  TotalAmount: 1,
  RecivedAmount: 1,
  RemainingAmount: 1,
  PaymentDetail: 1,
  Remarks: 1,
};

const DISTRIBUTOR_PROJECTION = {
  DitributorInvoiceCode: 1,
  InvoiceDate: 1,
  Distrbutor: 1,
  Store: 1,
  TotalAmount: 1,
  RecivedAmount: 1,
  Remaining: 1,
  Remarks: 1,
  PostStatus: 1,
};

export class InvoiceAgingRepository {
  async findSalesRows({
    startDate,
    endDate,
    stores,
    clients,
    separateCheque,
    withRemarks,
  }) {
    const match = {
      SalesInvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
      PostStatus: true,
      RemainingAmount: { $gte: invoiceAgingMinRemaining },
      ...storeMatch(stores),
      ...clientMatch(clients),
    };

    const docs = await SalesInvoice.collection
      .find(match)
      .project(SALES_PROJECTION)
      .toArray();

    const rows = [];
    for (const doc of docs) {
      if (separateCheque && !hasChequePayment(doc.PaymentDetail)) continue;
      if (!remarksOk(doc.Remarks, withRemarks)) continue;
      rows.push({
        source: "sales",
        invoice: doc.SalesInvoice || "",
        salesFlowRef: doc.SalesFlowRef || "",
        date: doc.SalesInvoiceDate || "",
        clientId: doc.Client,
        orderBookerId: doc.OrderBooker,
        storeId: doc.Store,
        totalAmount: asNum(doc.TotalAmount),
        receivedAmount: asNum(doc.RecivedAmount),
        remainingAmount: asNum(doc.RemainingAmount),
        remarks: doc.Remarks || "",
      });
    }
    return rows;
  }

  async findDistributorRows({
    startDate,
    endDate,
    stores,
    distributors,
    separateCheque,
    withRemarks,
  }) {
    if (separateCheque) return [];

    const distributorValues = oidList(distributors);
    const match = {
      InvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
      // Migrated legacy invoices store PostStatus as "true"; new ones as "Posted".
      PostStatus: { $in: ["Posted", "true", true] },
      Remaining: { $gte: invoiceAgingMinRemaining },
      ...storeMatch(stores),
      ...(distributorValues.length
        ? { Distrbutor: { $in: distributorValues } }
        : {}),
    };

    const docs = await DistrbutorInvoice.collection
      .find(match)
      .project(DISTRIBUTOR_PROJECTION)
      .toArray();

    const rows = [];
    for (const doc of docs) {
      if (!remarksOk(doc.Remarks, withRemarks)) continue;
      rows.push({
        source: "distributor",
        invoice: doc.DitributorInvoiceCode || "",
        salesFlowRef: "",
        date: doc.InvoiceDate || "",
        clientId: doc.Distrbutor,
        orderBookerId: null,
        storeId: doc.Store,
        totalAmount: asNum(doc.TotalAmount),
        receivedAmount: asNum(doc.RecivedAmount),
        remainingAmount: asNum(doc.Remaining),
        remarks: doc.Remarks || "",
        isDistributor: true,
      });
    }
    return rows;
  }

  async findOpeningRows({ startDate, endDate, clients, withRemarks }) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const clientSet = new Set(
      (clients || []).map((id) => String(id).trim()).filter(Boolean),
    );

    // sanitizeFilter is on globally — operators must be wrapped in trusted().
    const openings = await InvoiceOpening.find({
      softDelete: mongoose.trusted({ $ne: true }),
    })
      .select("InvoiceData")
      .lean();

    const rows = [];
    for (const opening of openings) {
      for (const line of opening.InvoiceData || []) {
        const dateRaw = line.date || line.Date || line.InvoiceDate || "";
        if (!dateRaw) continue;
        const d = new Date(dateRaw);
        if (!Number.isFinite(d.getTime()) || d < start || d > end) continue;

        const clientId = line.Client || null;
        const clientKey = clientId ? String(clientId) : "";
        if (clientSet.size && !clientSet.has(clientKey)) continue;

        const totalAmount = asNum(line.Amount ?? line.TotalAmount);
        const receivedAmount = asNum(
          line.RecivedAmount ?? line.ReceivedAmount ?? line.receivedAmount,
        );
        const remainingAmount = asNum(
          line.RemaingAmount ??
            line.RemainingAmount ??
            totalAmount - receivedAmount,
        );
        if (remainingAmount < invoiceAgingMinRemaining) continue;

        const remarks = line.Remarks || line.remarks || "";
        if (!remarksOk(remarks, withRemarks)) continue;

        rows.push({
          source: "opening",
          invoice: line.Invoice || line.invoice || "",
          salesFlowRef: "",
          date: String(dateRaw).slice(0, 10),
          clientId,
          orderBookerId: null,
          storeId: line.Store || null,
          totalAmount,
          receivedAmount,
          remainingAmount,
          remarks,
        });
      }
    }
    return rows;
  }

  async attachLookups(rows = []) {
    if (!rows.length) return rows;

    const db = mongoose.connection.db;
    const oid = oidCache();
    const clientIds = new Map();
    const distributorIds = new Map();
    const bookerIds = new Map();
    const storeIds = new Map();

    for (const row of rows) {
      row.clientId = oid(row.clientId);
      row.orderBookerId = oid(row.orderBookerId);
      row.storeId = oid(row.storeId);
      if (row.clientId) {
        if (row.isDistributor) {
          distributorIds.set(String(row.clientId), row.clientId);
        } else {
          clientIds.set(String(row.clientId), row.clientId);
        }
      }
      if (row.orderBookerId) {
        bookerIds.set(String(row.orderBookerId), row.orderBookerId);
      }
      if (row.storeId) storeIds.set(String(row.storeId), row.storeId);
    }

    const [clients, distributors, , stores] = await Promise.all([
      loadByIds(db, Customer.collection.name, clientIds, {
        code: 1,
        CutomerName: 1,
        SalesFlowRef: 1,
      }),
      loadByIds(db, Distributor.collection.name, distributorIds, {
        DistrbutorSystemCode: 1,
        DistrbutorName: 1,
        OldCode: 1,
        OrderBooker: 1,
      }),
      Promise.resolve(null),
      loadByIds(db, "stores", storeIds, { code: 1, StoreName: 1 }),
    ]);

    // Distributor invoices carry no booker — the distributor's own booker is used.
    for (const row of rows) {
      if (!row.isDistributor || row.orderBookerId || !row.clientId) continue;
      const dist = distributors.get(String(row.clientId));
      row.orderBookerId = oid(dist?.OrderBooker);
      if (row.orderBookerId) {
        bookerIds.set(String(row.orderBookerId), row.orderBookerId);
      }
    }
    const projection = { OrderBookerName: 1, name: 1 };
    const [customerBookers, distributorBookers] = await Promise.all([
      loadByIds(db, OrderBooker.collection.name, bookerIds, projection),
      loadByIds(
        db,
        DistributorOrderBooker.collection.name,
        bookerIds,
        projection,
      ),
    ]);
    const bookers = new Map([...customerBookers, ...distributorBookers]);

    for (const row of rows) {
      if (row.isDistributor) {
        const dist = row.clientId
          ? distributors.get(String(row.clientId))
          : null;
        row.clientCode = dist?.OldCode || dist?.DistrbutorSystemCode || "";
        row.clientName = dist?.DistrbutorName || "";
      } else {
        const client = row.clientId ? clients.get(String(row.clientId)) : null;
        row.clientCode = client?.SalesFlowRef || client?.code || "";
        row.clientName = client?.CutomerName || "";
      }
      const booker = row.orderBookerId
        ? bookers.get(String(row.orderBookerId))
        : null;
      const store = row.storeId ? stores.get(String(row.storeId)) : null;
      row.orderBookerName = booker?.OrderBookerName || booker?.name || "";
      row.department = store?.StoreName || store?.code || "";
    }

    return rows;
  }
}
