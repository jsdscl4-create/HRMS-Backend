import mongoose from "mongoose";
import {
  invoicePaymentAgingChequeCollections,
  invoicePaymentAgingChunkSize,
  invoicePaymentAgingPendingReceiptStatuses,
  invoicePaymentAgingSkippedRefs,
  invoicePaymentAgingUnusedChequeStatuses,
} from "../../../../constants/InvoicePaymentAging.constants.js";
import { Voucher } from "../../../../model/voucher.model.js";
import {
  asNum,
  loadByIds,
  oidCache,
  storeMatch,
} from "../../../../utils/reportLookups.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { InvoiceOpening } from "../../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { PaymentReceived } from "../../../transactions/paymentReceived/paymentReceived.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";

const text = (value) => String(value ?? "").trim();

const uniqueRefs = (values = []) => [
  ...new Set(values.map(text).filter(Boolean)),
];

const chunked = (items, size = invoicePaymentAgingChunkSize) => {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
};

const isUnpostedVoucher = (status) =>
  status === false ||
  ["false", "unpost"].includes(String(status ?? "").toLowerCase());

const isUnusedChequeStatus = (status) =>
  invoicePaymentAgingUnusedChequeStatuses.includes(
    text(status).toLowerCase().replace(/[\s_-]/g, ""),
  );

/** ref → (entryId → entry). Entry ids de-duplicate a row reached via two refs. */
const addEntry = (map, ref, id, entry) => {
  if (!ref) return;
  let bucket = map.get(ref);
  if (!bucket) {
    bucket = new Map();
    map.set(ref, bucket);
  }
  if (!bucket.has(id)) bucket.set(id, entry);
};

const SALES_PROJECTION = {
  SalesInvoice: 1,
  SalesFlowRef: 1,
  SalesInvoiceDate: 1,
  Client: 1,
  Store: 1,
  TotalAmount: 1,
  RecivedAmount: 1,
  RemainingAmount: 1,
};

const DISTRIBUTOR_PROJECTION = {
  DitributorInvoiceCode: 1,
  InvoiceDate: 1,
  Distrbutor: 1,
  Store: 1,
  TotalAmount: 1,
  RecivedAmount: 1,
  Remaining: 1,
};

const VOUCHER_PROJECTION = {
  VoucherNumber: 1,
  VoucherDate: 1,
  ChequeNumber: 1,
  status: 1,
  "VoucharData.ClientRef2": 1,
  "VoucharData.Ref": 1,
  "VoucharData.ChqRef": 1,
  "VoucharData.Chq": 1,
  "VoucharData.Credit": 1,
  "VoucharData.Debit": 1,
};

export class InvoicePaymentAgingRepository {
  async findSalesInvoices({ startDate, endDate, stores }) {
    const docs = await SalesInvoice.collection
      .find({
        SalesInvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
        PostStatus: true,
        ...storeMatch(stores),
      })
      .project(SALES_PROJECTION)
      .toArray();

    return docs.map((doc) => {
      const total = asNum(doc.TotalAmount);
      const received = asNum(doc.RecivedAmount);
      return {
        type: "Sales",
        invoice: text(doc.SalesInvoice),
        salesFlowRef: text(doc.SalesFlowRef),
        date: text(doc.SalesInvoiceDate),
        clientId: doc.Client,
        totalAmount: total,
        agingRemaining:
          doc.RemainingAmount != null
            ? asNum(doc.RemainingAmount)
            : total - received,
        refs: uniqueRefs([doc.SalesInvoice, doc.SalesFlowRef]),
      };
    });
  }

  async findDistributorInvoices({ startDate, endDate, stores }) {
    const docs = await DistrbutorInvoice.collection
      .find({
        InvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
        // Migrated legacy invoices store PostStatus as "true"; new ones as "Posted".
        PostStatus: { $in: ["Posted", "true", true] },
        ...storeMatch(stores),
      })
      .project(DISTRIBUTOR_PROJECTION)
      .toArray();

    return docs.map((doc) => {
      const total = asNum(doc.TotalAmount);
      const received = asNum(doc.RecivedAmount);
      const code = text(doc.DitributorInvoiceCode);
      return {
        type: "Distributor",
        invoice: code,
        salesFlowRef: code,
        date: text(doc.InvoiceDate),
        clientId: doc.Distrbutor,
        isDistributor: true,
        totalAmount: total,
        agingRemaining:
          doc.Remaining != null ? asNum(doc.Remaining) : total - received,
        refs: uniqueRefs([code]),
      };
    });
  }

  async findOpeningInvoices({ startDate, endDate, stores }) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    const storeSet = new Set((stores || []).map(text));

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
        // Lines without a store belong to every department.
        if (line.Store && storeSet.size && !storeSet.has(text(line.Store))) {
          continue;
        }

        const invoice = text(line.Invoice || line.SalesInvoice || line.invoice);
        const total = asNum(line.Amount ?? line.TotalAmount);
        rows.push({
          type: "Opening",
          invoice,
          salesFlowRef: text(line.SalesFlowRef) || invoice,
          date: String(dateRaw).slice(0, 10),
          clientId: line.Client || null,
          totalAmount: total,
          agingRemaining: total - asNum(line.RecivedAmount),
          refs: uniqueRefs([invoice, line.SalesFlowRef]),
        });
      }
    }
    return rows;
  }

  /**
   * Voucher rows (and unposted receipts) that settle the given invoice refs.
   * A row counts for a ref when ClientRef2 or Ref equals it; legacy cheque
   * rows carry a combined Ref and list the split in ChqRef [{ ref, Am }].
   */
  async findPayments(refs) {
    const wanted = new Set(refs);
    const payments = new Map();

    for (const chunk of chunked(refs)) {
      const vouchers = await Voucher.collection
        .find(
          {
            $or: [
              { "VoucharData.ClientRef2": { $in: chunk } },
              { "VoucharData.Ref": { $in: chunk } },
              { "VoucharData.ChqRef.ref": { $in: chunk } },
            ],
          },
          { projection: VOUCHER_PROJECTION },
        )
        .toArray();

      for (const voucher of vouchers) {
        if (isUnpostedVoucher(voucher.status)) continue;
        const voucherId = String(voucher._id);
        const at = voucher.VoucherDate
          ? new Date(voucher.VoucherDate).getTime()
          : 0;
        const base = {
          voucher: text(voucher.VoucherNumber),
          at,
        };

        (voucher.VoucharData || []).forEach((row, rowIndex) => {
          const chequeNo = text(row.Chq) || text(voucher.ChequeNumber);
          if (Array.isArray(row.ChqRef) && row.ChqRef.length) {
            row.ChqRef.forEach((part, partIndex) => {
              const ref = text(part?.ref);
              if (!wanted.has(ref)) return;
              addEntry(payments, ref, `${voucherId}:${rowIndex}:c${partIndex}`, {
                ...base,
                payment: asNum(part.Am ?? part.am ?? part.amount),
                chequeNo,
              });
            });
            return;
          }
          for (const ref of uniqueRefs([row.ClientRef2, row.Ref])) {
            if (!wanted.has(ref)) continue;
            addEntry(payments, ref, `${voucherId}:${rowIndex}`, {
              ...base,
              payment: asNum(row.Credit),
              chequeNo,
            });
          }
        });
      }
    }

    const receipts = await PaymentReceived.collection
      .find(
        { status: { $in: invoicePaymentAgingPendingReceiptStatuses } },
        { projection: { ReciptNumber: 1, ReciptDate: 1, ReciptData: 1 } },
      )
      .toArray();

    for (const receipt of receipts) {
      const receiptId = String(receipt._id);
      const at = receipt.ReciptDate
        ? new Date(receipt.ReciptDate).getTime() || 0
        : 0;
      (receipt.ReciptData || []).forEach((row, rowIndex) => {
        const ref = text(row.ClientRef2 || row.Ref);
        if (
          !wanted.has(ref) ||
          invoicePaymentAgingSkippedRefs.includes(ref)
        ) {
          return;
        }
        const payment = asNum(row.Credit);
        if (!payment && !asNum(row.Debit)) return;
        addEntry(payments, ref, `rc:${receiptId}:${rowIndex}`, {
          voucher: text(receipt.ReciptNumber),
          at,
          payment,
          chequeNo: text(row.Chq || row.chq || row.ChqNumber),
        });
      });
    }

    return payments;
  }

  /** Cheques received but not yet realised, keyed by invoice ref. */
  async findUnusedCheques(refs) {
    const db = mongoose.connection.db;
    const cheques = new Map();

    for (const collectionName of invoicePaymentAgingChequeCollections) {
      for (const chunk of chunked(refs)) {
        let docs = [];
        try {
          docs = await db
            .collection(collectionName)
            .find(
              { "grouped.items.Invoice": { $in: chunk } },
              { projection: { grouped: 1 } },
            )
            .toArray();
        } catch {
          docs = [];
        }

        const wanted = new Set(chunk);
        for (const doc of docs) {
          const groups = Array.isArray(doc.grouped)
            ? doc.grouped
            : doc.grouped
              ? [doc.grouped]
              : [];
          groups.forEach((group, groupIndex) => {
            if (group.knockoffReversed === true) return;
            const items = Array.isArray(group.items)
              ? group.items
              : group.items
                ? [group.items]
                : [];
            items.forEach((item, itemIndex) => {
              const ref = text(item.Invoice);
              if (!wanted.has(ref)) return;
              // `staus` is the schema's (misspelled) field; legacy rows also carry `status`.
              const status = item.status || item.staus || group.status;
              if (
                !isUnusedChequeStatus(status) ||
                !isUnusedChequeStatus(item.staus)
              ) {
                return;
              }
              addEntry(
                cheques,
                ref,
                `${collectionName}:${doc._id}:${groupIndex}:${itemIndex}`,
                {
                  amount: asNum(item.Amount),
                  number: text(item.chq || group.chq),
                },
              );
            });
          });
        }
      }
    }
    return cheques;
  }

  async findClients(rows = []) {
    const db = mongoose.connection.db;
    const oid = oidCache();
    const customerIds = new Map();
    const distributorIds = new Map();

    for (const row of rows) {
      const id = oid(row.clientId);
      if (!id) continue;
      (row.isDistributor ? distributorIds : customerIds).set(String(id), id);
    }

    const [customers, distributors] = await Promise.all([
      loadByIds(db, Customer.collection.name, customerIds, {
        code: 1,
        CutomerName: 1,
        SalesFlowRef: 1,
      }),
      loadByIds(db, Distributor.collection.name, distributorIds, {
        DistrbutorSystemCode: 1,
        DistrbutorName: 1,
        OldCode: 1,
      }),
    ]);

    const clients = new Map();
    for (const [id, doc] of customers) {
      clients.set(id, {
        name: doc.CutomerName || "",
        code: doc.SalesFlowRef || doc.code || "",
      });
    }
    for (const [id, doc] of distributors) {
      clients.set(id, {
        name: doc.DistrbutorName || "",
        code: doc.OldCode || doc.DistrbutorSystemCode || "",
      });
    }
    return clients;
  }
}
