import mongoose from "mongoose";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { getPaymentDetail } from "./dailySalesReport.payments.js";

const text = (value) => String(value ?? "").trim();

const SALES_PROJECTION = {
  SalesInvoice: 1,
  SalesInvoiceDate: 1,
  SalesFlowRef: 1,
  Client: 1,
  Store: 1,
  OrderBooker: 1,
  OrderBookerTo: 1,
  OrderBookerFrom: 1,
  TotalAmount: 1,
  RecivedAmount: 1,
  RemainingAmount: 1,
  PaymentDetail: 1,
  Shortage: 1,
  PostStatus: 1,
};

/** Keep sales row when any of OrderBooker / To / From is in the selected list. */
const bookerOr = (bookerIds = []) => {
  const values = oidList(bookerIds);
  if (!values.length) return null;
  return {
    $or: [
      { OrderBooker: { $in: values } },
      { OrderBookerTo: { $in: values } },
      { OrderBookerFrom: { $in: values } },
    ],
  };
};

const normalizeSales = (doc) => {
  const payment = getPaymentDetail(doc);
  return {
    salesInvoice: text(doc.SalesInvoice),
    salesFlowRef: text(doc.SalesFlowRef),
    salesInvoiceDate: text(doc.SalesInvoiceDate),
    clientId: text(doc.Client),
    storeId: text(doc.Store),
    orderBookerId: text(doc.OrderBooker),
    totalAmount: payment.totalAmount,
    chequeNumber: payment.chequeNumber,
    chequeAmount: payment.chequeAmount,
    cashAmount: payment.cashAmount,
    cashAfterShortage: payment.cashAfterShortage,
    shortage: payment.shortage,
    creditAmount: payment.creditAmount,
  };
};

export class DailySalesReportRepository {
  /**
   * Posted SalesInvoice only — never DistrbutorInvoice.
   * Empty orderBookerIds = all sales bookers. Empty storeIds = all stores.
   */
  async findRawRows({ startDate, endDate, storeIds, orderBookerIds }) {
    const match = {
      SalesInvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
      PostStatus: true,
    };
    const bookerFilter = bookerOr(orderBookerIds);
    if (bookerFilter) Object.assign(match, bookerFilter);
    // Empty storeIds = all stores. Never use $in: [] (matches nothing).
    const storeValues = oidList(storeIds);
    if (storeValues.length) match.Store = { $in: storeValues };

    const docs = await SalesInvoice.collection
      .find(match, { projection: SALES_PROJECTION })
      .toArray();

    return docs.map(normalizeSales);
  }

  async loadLookups(rows) {
    const customerIds = new Set();
    const storeIds = new Set();
    const bookerIds = new Set();
    for (const row of rows) {
      if (row.clientId) customerIds.add(row.clientId);
      if (row.storeId) storeIds.add(row.storeId);
      if (row.orderBookerId) bookerIds.add(row.orderBookerId);
    }

    const [customers, stores, bookers] = await Promise.all([
      customerIds.size
        ? Customer.collection
            .find(
              { _id: { $in: oidList([...customerIds]) } },
              {
                projection: {
                  CutomerName: 1,
                  SalesFlowRef: 1,
                  code: 1,
                  OrderBooker: 1,
                },
              },
            )
            .toArray()
        : [],
      storeIds.size
        ? mongoose.connection.db
            .collection("stores")
            .find(
              { _id: { $in: oidList([...storeIds]) } },
              { projection: { StoreName: 1, code: 1 } },
            )
            .toArray()
        : [],
      bookerIds.size
        ? OrderBooker.collection
            .find(
              { _id: { $in: oidList([...bookerIds]) } },
              { projection: { OrderBookerName: 1 } },
            )
            .toArray()
        : [],
    ]);

    const customerById = new Map(
      customers.map((doc) => [
        String(doc._id),
        {
          name: text(doc.CutomerName) || "N/A",
          code: text(doc.SalesFlowRef) || text(doc.code) || "N/A",
        },
      ]),
    );
    const storeById = new Map(
      stores.map((doc) => [
        String(doc._id),
        text(doc.StoreName) || text(doc.code) || "N/A",
      ]),
    );
    const bookerById = new Map(
      bookers.map((doc) => [
        String(doc._id),
        text(doc.OrderBookerName) || "N/A",
      ]),
    );

    return { customerById, storeById, bookerById };
  }
}
