import mongoose from "mongoose";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { InvoiceOpening } from "../../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { CustomerChqReceived } from "../../../transactions/customerCheque/customerCheque.model.js";
import {
  asNum,
  loadByIds,
  oidCache,
  oidList,
} from "../../../../utils/reportLookups.js";

const clientMatch = (clients = []) => {
  const values = oidList(clients);
  if (!values.length) return {};
  return { Client: { $in: values } };
};

/**
 * Live getOnlyInvoiceAging uses string Store ids only (comma list).
 * Mixing ObjectIds changes the match set vs JS-ERP.
 */
const stringStoreMatch = (stores = []) => {
  const ids = (stores || []).map((id) => String(id || "").trim()).filter(Boolean);
  return ids.length ? { Store: { $in: ids } } : {};
};

/** withRemarks=true → only non-empty Remarks; false → only blank; null → no filter */
const remarksOk = (remarks, withRemarks) => {
  if (withRemarks == null) return true;
  const text = String(remarks ?? "").trim();
  return withRemarks ? text.length > 0 : text.length === 0;
};

const toDoubleExpr = (path) => ({
  $convert: { input: { $ifNull: [path, 0] }, to: "double", onError: 0, onNull: 0 },
});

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
  RemaingAmount: 1,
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
  RemainingAmount: 1,
  RemaingAmount: 1,
  Remarks: 1,
};

/** Live InvoiceAgingPopup: RemainingAmount ?? RemaingAmount ?? Remaining ?? Amount-Recived. */
const lineRemaining = (row) => {
  const raw =
    row?.RemainingAmount ?? row?.RemaingAmount ?? row?.Remaining;
  if (raw != null && raw !== "") return asNum(raw);
  return asNum(row?.Amount ?? row?.TotalAmount) - asNum(row?.RecivedAmount);
};

export class InvoiceAgingRepository {
  /**
   * Posted sales in range — unpaid = TotalAmount !== RecivedAmount (live loose).
   */
  async findSalesRows({ startDate, endDate, stores, clients, withRemarks }) {
    const match = {
      SalesInvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
      PostStatus: true,
      ...stringStoreMatch(stores),
      ...clientMatch(clients),
    };

    const docs = await SalesInvoice.collection
      .find(match)
      .project(SALES_PROJECTION)
      .toArray();

    const rows = [];
    for (const doc of docs) {
      // Live: TotalAmount !== RecivedAmount (no Number() — openings rely on this too).
      if (doc?.TotalAmount === doc?.RecivedAmount) continue;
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
        remainingAmount: lineRemaining(doc),
        remarks: doc.Remarks || "",
      });
    }
    return rows;
  }

  /**
   * Distributor invoices — live: date + store + $expr Total != Recived (no PostStatus).
   */
  async findDistributorRows({
    startDate,
    endDate,
    stores,
    distributors,
    withRemarks,
  }) {
    const distributorValues = oidList(distributors);
    const match = {
      InvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
      ...stringStoreMatch(stores),
      ...(distributorValues.length
        ? { Distrbutor: { $in: distributorValues } }
        : {}),
      $expr: {
        $ne: [toDoubleExpr("$TotalAmount"), toDoubleExpr("$RecivedAmount")],
      },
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
        remainingAmount: lineRemaining(doc),
        remarks: doc.Remarks || "",
        isDistributor: true,
      });
    }
    return rows;
  }

  /**
   * Opening invoice lines — live: date in range + Amount !== RecivedAmount.
   */
  async findOpeningRows({ startDate, endDate, clients, withRemarks }) {
    const start = new Date(startDate);
    const end = new Date(endDate);

    const clientSet = new Set(
      (clients || []).map((id) => String(id).trim()).filter(Boolean),
    );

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

        if (Number(line?.Amount) === Number(line?.RecivedAmount)) continue;

        const clientId = line.Client || null;
        const clientKey = clientId ? String(clientId) : "";
        if (clientSet.size && !clientSet.has(clientKey)) continue;

        const remarks = line.Remarks || line.remarks || "";
        if (!remarksOk(remarks, withRemarks)) continue;

        const totalAmount = asNum(line.Amount ?? line.TotalAmount);
        const receivedAmount = asNum(
          line.RecivedAmount ?? line.ReceivedAmount ?? line.receivedAmount,
        );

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
          remainingAmount: lineRemaining({
            ...line,
            Amount: totalAmount,
            RecivedAmount: receivedAmount,
          }),
          remarks,
        });
      }
    }
    return rows;
  }

  /**
   * Exact JS-ERP getOnlyUnused → invoice amount map (legacy collection).
   * Keeps Pending / Deposit / Received; drops Bounce, Realize, Clear, Reject, Return.
   */
  async unusedChequeAmountByInvoice() {
    const db = CustomerChqReceived.db;
    const docs = await db
      .collection("customerchqreciveds")
      .find({})
      .project({ grouped: 1 })
      .toArray();

    const allItems = docs.flatMap((doc) =>
      (doc.grouped || []).flatMap((group) =>
        (group.items || []).map((item) => ({
          ...item,
          status: item.status,
          staus: item.staus,
        })),
      ),
    );

    const onlyPending = allItems
      .filter((item) => {
        const status = item.status || item.staus;
        return (
          status !== "Bounce" &&
          status !== "Realize" &&
          status !== "Reject" &&
          status !== "Clear" &&
          status !== "ReturntoCustomer" &&
          status !== "Return to customer"
        );
      })
      .filter((val) => val.staus !== "Return to customer")
      .filter((chq) => chq.staus !== "Bounce")
      .filter((re) => re.staus !== "Realize")
      .filter((ret) => ret.staus !== "ReturntoCustomer")
      .filter((val) => val.staus !== "Clear")
      .filter((val) => val.staus !== "Reject");

    const map = {};
    for (const item of onlyPending) {
      if (
        item.Invoice === undefined ||
        item.Invoice === null ||
        item.Invoice === ""
      ) {
        continue;
      }
      const inv = String(item.Invoice);
      map[inv] = (map[inv] || 0) + (Number(item.Amount) || 0);
    }
    return map;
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
