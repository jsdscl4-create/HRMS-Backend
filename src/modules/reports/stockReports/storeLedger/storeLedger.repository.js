import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { PaymentReceived } from "../../../transactions/paymentReceived/paymentReceived.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { objectIdIn, toObjectId } from "../../../../utils/objectId.js";
import { voucherDateRange } from "../../accountReports/clientLedger/clientLedger.repository.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const AGG = { allowDiskUse: true };

/** Unposted receipts: HRMS Pending + legacy JS-ERP "False". */
const UNPOSTED_RECEIPT_STATUS = ["Pending", "False"];

/** Bypass Mongoose cast (same pattern as stockFlow) — avoids CastError → "Invalid id". */
const agg = (Model, pipeline) =>
  Model.collection.aggregate(pipeline, AGG).toArray();

const toAmountExpr = (fieldPath) => voucherAmountExpr({
      $replaceAll: {
        input: { $toString: { $ifNull: [fieldPath, "0"] } },
        find: ",",
        replacement: "",
      },
    });

/** Client present: ObjectId or non-empty string (legacy). */
const hasClientMatch = (clientPath) => ({
  $expr: {
    $and: [
      { $ne: [{ $ifNull: [clientPath, null] }, null] },
      {
        $not: {
          $in: [
            {
              $toString: { $ifNull: [clientPath, ""] },
            },
            ["", "null", "undefined"],
          ],
        },
      },
    ],
  },
});

const voucherPipeline = (startDate, endDate) => [
  {
    $match: {
      ...voucherDateRange(startDate, endDate),
      VoucherType: { $in: ["BR", "CR"] },
    },
  },
  {
    $project: {
      VoucherNumber: 1,
      VoucherDate: 1,
      VoucherType: 1,
      status: 1,
      VoucharData: 1,
    },
  },
  { $unwind: "$VoucharData" },
  { $match: hasClientMatch("$VoucharData.Client") },
  {
    $project: {
      _id: 0,
      Account: "$VoucharData.Account",
      VoucherNumber: 1,
      status: 1,
      VoucherDate: {
        $cond: [
          { $eq: [{ $type: "$VoucherDate" }, "date"] },
          {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$VoucherDate",
            },
          },
          { $substrBytes: [{ $toString: "$VoucherDate" }, 0, 10] },
        ],
      },
      Client: "$VoucharData.Client",
      Credit: toAmountExpr("$VoucharData.Credit"),
      Debit: toAmountExpr("$VoucharData.Debit"),
      ClientRef2: { $ifNull: ["$VoucharData.ClientRef2", ""] },
      Ref: { $ifNull: ["$VoucharData.Ref", ""] },
      Narration: { $ifNull: ["$VoucharData.Narration", ""] },
      Chq: { $ifNull: ["$VoucharData.Chq", "$VoucharData.chq"] },
      VoucherType: 1,
      Type: { $literal: "StoreLedger" },
      store: { $ifNull: ["$VoucharData.store", "0"] },
      source: { $literal: "voucher" },
    },
  },
];

const receiptPipeline = (startDate, endDate) => [
  {
    $match: {
      ReciptDate: { $gte: String(startDate), $lte: String(endDate) },
      status: { $in: UNPOSTED_RECEIPT_STATUS },
    },
  },
  {
    $project: {
      ReciptNumber: 1,
      ReciptDate: 1,
      status: 1,
      ReciptData: 1,
    },
  },
  { $unwind: "$ReciptData" },
  { $match: hasClientMatch("$ReciptData.Client") },
  {
    $project: {
      _id: 0,
      Account: "$ReciptData.Account",
      VoucherNumber: "$ReciptNumber",
      status: 1,
      VoucherDate: "$ReciptDate",
      Client: "$ReciptData.Client",
      Credit: toAmountExpr("$ReciptData.Credit"),
      Debit: toAmountExpr("$ReciptData.Debit"),
      ClientRef2: { $ifNull: ["$ReciptData.ClientRef2", ""] },
      Ref: { $ifNull: ["$ReciptData.Ref", ""] },
      Narration: { $ifNull: ["$ReciptData.Narration", ""] },
      Chq: { $ifNull: ["$ReciptData.Chq", "$ReciptData.chq"] },
      VoucherType: { $literal: "BR" },
      Type: { $literal: "StoreLedger" },
      store: { $ifNull: ["$ReciptData.store", "0"] },
      source: { $literal: "receipt" },
    },
  },
];

export class StoreLedgerRepository {
  async aggregateVoucherLines(startDate, endDate) {
    return agg(Voucher, voucherPipeline(startDate, endDate));
  }

  async aggregateReceiptLines(startDate, endDate) {
    return agg(PaymentReceived, receiptPipeline(startDate, endDate));
  }

  async findInvoicesByNumbers(invoiceNos) {
    if (!invoiceNos?.length) return [];
    try {
      return await SalesInvoice.collection
        .find(
          {
            $or: [
              { SalesInvoice: { $in: invoiceNos } },
              { SalesFlowRef: { $in: invoiceNos } },
            ],
          },
          {
            projection: {
              SalesInvoice: 1,
              Store: 1,
              SalesFlowRef: 1,
              SalesInvoiceDate: 1,
              Client: 1,
            },
          },
        )
        .toArray();
    } catch (err) {
      console.error("[StoreLedger] findInvoicesByNumbers", err?.message);
      return [];
    }
  }

  async findStoresByIds(storeIds) {
    const inFilter = objectIdIn(storeIds);
    if (!inFilter) return [];
    try {
      return await Store.find({ _id: inFilter, ...notDeleted })
        .select("StoreName")
        .lean();
    } catch (err) {
      console.error("[StoreLedger] findStoresByIds", err?.message);
      return [];
    }
  }

  async findCustomersByIds(clientIds) {
    const inFilter = objectIdIn(clientIds);
    if (!inFilter) return [];
    try {
      return await Customer.find({ _id: inFilter, ...notDeleted })
        .select("CutomerName SalesFlowRef")
        .lean();
    } catch (err) {
      console.error("[StoreLedger] findCustomersByIds", err?.message);
      return [];
    }
  }

  /** Ensure report-friendly indexes exist (idempotent). */
  async ensureIndexes() {
    await Promise.all([
      Voucher.collection.createIndex(
        { VoucherDate: 1, VoucherType: 1 },
        { name: "store_ledger_voucher_date_type", background: true },
      ),
      PaymentReceived.collection.createIndex(
        { ReciptDate: 1, status: 1 },
        { name: "store_ledger_receipt_date_status", background: true },
      ),
      SalesInvoice.collection.createIndex(
        { SalesInvoice: 1 },
        { name: "store_ledger_sales_invoice_no", background: true },
      ),
    ]);
  }
}

export const storeLedgerRepository = new StoreLedgerRepository();

/** Soft parse store ObjectId for filter maps. */
export const softStoreId = (value) => {
  const hex = String(value ?? "").trim();
  if (!hex || hex === "0") return "";
  const oid = toObjectId(hex);
  return oid ? String(oid) : hex;
};
