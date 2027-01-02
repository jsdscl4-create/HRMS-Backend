import mongoose from "mongoose";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { InvoiceOpening } from "../../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import {
  unusedChequeLines,
  unusedChequesForInvoice,
} from "../../../../utils/customerChequeLifecycle.js";
import {
  asNum,
  loadByIds,
  oidCache,
  oidList,
} from "../../../../utils/reportLookups.js";
import { money } from "../../../../utils/number.js";

const clientMatch = (clients = []) => {
  const values = oidList(clients);
  if (!values.length) return {};
  return { Client: { $in: values } };
};

/** Store refs may be legacy strings or ObjectIds — match both. */
const stringStoreMatch = (stores = []) => {
  const values = oidList(stores);
  return values.length ? { Store: { $in: values } } : {};
};

/** withRemarks=true → only non-empty Remarks; false → only blank; null → no filter */
const remarksOk = (remarks, withRemarks) => {
  if (withRemarks == null) return true;
  const text = String(remarks ?? "").trim();
  return withRemarks ? text.length > 0 : text.length === 0;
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

const totalOf = (row) =>
  asNum(row?.TotalAmount ?? row?.totalAmount ?? row?.Amount);

const receivedOf = (row) =>
  asNum(
    row?.RecivedAmount ??
      row?.ReceivedAmount ??
      row?.receivedAmount,
  );

/** Unpaid when received amount is not equal to total amount. */
export const isUnpaidInvoice = (row) =>
  money(totalOf(row)) !== money(receivedOf(row));

/**
 * Remaining field if present, including 0.
 * Fallback Amount - RecivedAmount is applied later with pending cheque
 * so a missing remaining is not double-counted.
 */
export const lineRemaining = (row) => {
  const raw =
    row?.RemainingAmount ?? row?.RemaingAmount ?? row?.Remaining;
  if (raw != null && raw !== "") return { remaining: asNum(raw), missing: false };
  return { remaining: totalOf(row) - receivedOf(row), missing: true };
};

export class InvoiceAgingRepository {
  /**
   * Posted sales in range — unpaid = RecivedAmount !== TotalAmount.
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
      if (!isUnpaidInvoice(doc)) continue;
      if (!remarksOk(doc.Remarks, withRemarks)) continue;
      rows.push({
        source: "sales",
        invoice: doc.SalesInvoice || "",
        salesFlowRef: doc.SalesFlowRef || "",
        date: doc.SalesInvoiceDate || "",
        clientId: doc.Client,
        orderBookerId: doc.OrderBooker,
        storeId: doc.Store,
        totalAmount: totalOf(doc),
        receivedAmount: receivedOf(doc),
        remainingAmount: lineRemaining(doc).remaining,
        remainingMissing: lineRemaining(doc).missing,
        remarks: doc.Remarks || "",
      });
    }
    return rows;
  }

  /**
   * Distributor invoices — date + store + RecivedAmount !== TotalAmount (no PostStatus).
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
    };

    const docs = await DistrbutorInvoice.collection
      .find(match)
      .project(DISTRIBUTOR_PROJECTION)
      .toArray();

    const rows = [];
    for (const doc of docs) {
      if (!isUnpaidInvoice(doc)) continue;
      if (!remarksOk(doc.Remarks, withRemarks)) continue;
      rows.push({
        source: "distributor",
        invoice: doc.DitributorInvoiceCode || "",
        salesFlowRef: "",
        date: doc.InvoiceDate || "",
        clientId: doc.Distrbutor,
        orderBookerId: null,
        storeId: doc.Store,
        totalAmount: totalOf(doc),
        receivedAmount: receivedOf(doc),
        remainingAmount: lineRemaining(doc).remaining,
        remainingMissing: lineRemaining(doc).missing,
        remarks: doc.Remarks || "",
        isDistributor: true,
      });
    }
    return rows;
  }

  /**
   * Opening invoice lines — date in range + RecivedAmount !== TotalAmount.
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

        if (!isUnpaidInvoice(line)) continue;

        const clientId = line.Client || null;
        const clientKey = clientId ? String(clientId) : "";
        if (clientSet.size && !clientSet.has(clientKey)) continue;

        const remarks = line.Remarks || line.remarks || "";
        if (!remarksOk(remarks, withRemarks)) continue;

        const totalAmount = totalOf(line);
        const receivedAmount = receivedOf(line);

        rows.push({
          source: "opening",
          invoice: line.Invoice || line.invoice || "",
          salesFlowRef: "",
          date: String(dateRaw).slice(0, 10),
          clientId,
          orderBookerId: line.OrderBooker || line.orderBooker || null,
          storeId: line.Store || null,
          totalAmount,
          receivedAmount,
          remainingAmount: lineRemaining({
            ...line,
            Amount: totalAmount,
            RecivedAmount: receivedAmount,
          }).remaining,
          remainingMissing: lineRemaining({
            ...line,
            Amount: totalAmount,
            RecivedAmount: receivedAmount,
          }).missing,
          remarks,
        });
      }
    }
    return rows;
  }

  /** Pending cheque lines from both JS-ERP and current collections. */
  async unusedChequeLines() {
    return unusedChequeLines();
  }

  chequesForInvoice(lines, row) {
    return unusedChequesForInvoice(lines, [
      row?.invoice,
      row?.salesFlowRef,
    ]);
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
