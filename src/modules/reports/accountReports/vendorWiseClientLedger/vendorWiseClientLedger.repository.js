import { oidList } from "../../../../utils/reportLookups.js";
import { Voucher } from "../../../../model/voucher.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { Vendor } from "../../../setups/productSetup/vendor/vendor.model.js";
import { ClientOpening } from "../../../setups/openings/clientOpening/clientOpening.model.js";
import { InvoiceOpening } from "../../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const text = (value) => String(value ?? "").trim();

const numExpr = (field) => voucherAmountExpr({
      $replaceAll: {
        input: { $toString: { $ifNull: [field, "0"] } },
        find: ",",
        replacement: "",
      },
    });

const stringExpr = (field) => ({
  $trim: {
    input: {
      $convert: {
        input: field,
        to: "string",
        onError: "",
        onNull: "",
      },
    },
  },
});

const dayStart = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
};

const dayEnd = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
};

const voucherDateMatch = (fromDay, toDay) => {
  const clauses = [];
  if (fromDay && toDay) {
    clauses.push({
      VoucherDate: { $gte: String(fromDay), $lte: String(toDay) },
    });
    clauses.push({
      VoucherDate: { $gte: dayStart(fromDay), $lte: dayEnd(toDay) },
    });
  } else if (fromDay) {
    clauses.push({ VoucherDate: { $gte: String(fromDay) } });
    clauses.push({ VoucherDate: { $gte: dayStart(fromDay) } });
  } else if (toDay) {
    clauses.push({ VoucherDate: { $lte: String(toDay) } });
    clauses.push({ VoucherDate: { $lte: dayEnd(toDay) } });
  }
  return clauses.length ? { $or: clauses } : {};
};

let indexesReady = false;

export class VendorWiseClientLedgerRepository {
  async ensureIndexes() {
    if (indexesReady) return;
    try {
      await Promise.all([
        Customer.collection.createIndex({ Vendor: 1 }),
        Voucher.collection.createIndex({
          VoucherDate: 1,
          "VoucharData.Client": 1,
        }),
        ClientOpening.collection.createIndex({ DateStart: 1, DateEnd: 1 }),
      ]);
    } catch {
      /* race ok */
    }
    indexesReady = true;
  }

  async findVendorById(vendorId) {
    const ids = oidList([vendorId]);
    if (!ids.length) return null;
    return Vendor.collection.findOne(
      { _id: { $in: ids }, softDelete: { $ne: true } },
      { projection: { VendorName: 1, code: 1 } },
    );
  }

  /** Customers whose Vendor array/string contains vendorId. */
  async findCustomersByVendor(vendorId) {
    const ids = oidList([vendorId]);
    if (!ids.length) return [];
    return Customer.collection
      .find(
        { Vendor: { $in: ids }, softDelete: { $ne: true } },
        {
          projection: {
            CutomerName: 1,
            code: 1,
            SalesFlowRef: 1,
          },
        },
      )
      .sort({ CutomerName: 1 })
      .toArray();
  }

  async findOpeningForStart(startDate) {
    const day = String(startDate);
    const covering = await ClientOpening.collection.findOne(
      {
        softDelete: { $ne: true },
        DateStart: { $lte: day },
        DateEnd: { $gte: day },
      },
      { sort: { DateStart: -1 } },
    );
    if (covering) return covering;
    return ClientOpening.collection.findOne(
      {
        softDelete: { $ne: true },
        DateStart: { $lte: day },
      },
      { sort: { DateStart: -1 } },
    );
  }

  /**
   * Chunk large vendor customer lists — a single $in of 9k+ ids hangs Mongo.
   */
  async #mapChunks(clientIds, mapper, { chunkSize = 250, concurrency = 3 } = {}) {
    const chunks = [];
    for (let i = 0; i < clientIds.length; i += chunkSize) {
      chunks.push(clientIds.slice(i, i + chunkSize));
    }
    const out = [];
    for (let i = 0; i < chunks.length; i += concurrency) {
      const batch = chunks.slice(i, i + concurrency);
      const parts = await Promise.all(batch.map((ids) => mapper(ids)));
      for (const part of parts) out.push(...part);
    }
    return out;
  }

  /** Opening components only: Σ Debit/Credit per client (no detail rows). */
  async findClientSumRows({ clientIds, dateFrom, dateTo }) {
    if (!clientIds?.length || !dateFrom || !dateTo || dateFrom > dateTo) {
      return [];
    }
    return this.#mapChunks(clientIds, async (ids) => {
      const clientRefs = oidList(ids);
      if (!clientRefs.length) return [];
      return Voucher.collection
        .aggregate(
          [
            {
              $match: {
                ...voucherDateMatch(dateFrom, dateTo),
                "VoucharData.Client": { $in: clientRefs },
              },
            },
            { $unwind: "$VoucharData" },
            {
              $match: {
                "VoucharData.Client": { $in: clientRefs },
              },
            },
            {
              $group: {
                _id: { $toString: "$VoucharData.Client" },
                debit: { $sum: numExpr("$VoucharData.Debit") },
                credit: { $sum: numExpr("$VoucharData.Credit") },
              },
            },
            {
              $project: {
                _id: 0,
                clientId: "$_id",
                debit: 1,
                credit: 1,
              },
            },
          ],
          { allowDiskUse: true },
        )
        .toArray();
    });
  }

  /**
   * Period detail lines grouped by (Client, VoucherNumber, VoucherDate, Ref).
   */
  async findGroupedVoucherRows({ clientIds, dateFrom, dateTo }) {
    if (!clientIds?.length || !dateFrom || !dateTo || dateFrom > dateTo) {
      return [];
    }
    return this.#mapChunks(clientIds, async (ids) => {
      const clientRefs = oidList(ids);
      if (!clientRefs.length) return [];

      return Voucher.collection
        .aggregate(
          [
            {
              $match: {
                ...voucherDateMatch(dateFrom, dateTo),
                "VoucharData.Client": { $in: clientRefs },
              },
            },
            {
              $addFields: {
                VoucharData: {
                  $filter: {
                    input: { $ifNull: ["$VoucharData", []] },
                    as: "line",
                    cond: { $in: ["$$line.Client", clientRefs] },
                  },
                },
              },
            },
            { $unwind: "$VoucharData" },
            {
              $project: {
                _id: 0,
                voucherId: { $toString: "$_id" },
                Client: "$VoucharData.Client",
                VoucherNumber: stringExpr("$VoucherNumber"),
                VoucherType: stringExpr("$VoucherType"),
                VoucherDate: "$VoucherDate",
                Debit: numExpr("$VoucharData.Debit"),
                Credit: numExpr("$VoucharData.Credit"),
                Ref: {
                  $let: {
                    vars: {
                      ref2: stringExpr("$VoucharData.ClientRef2"),
                      ref: stringExpr("$VoucharData.Ref"),
                    },
                    in: {
                      $cond: [
                        { $gt: [{ $strLenCP: "$$ref2" }, 0] },
                        "$$ref2",
                        "$$ref",
                      ],
                    },
                  },
                },
                Narration: stringExpr("$VoucharData.Narration"),
              },
            },
            {
              $group: {
                _id: {
                  Client: "$Client",
                  VoucherNumber: "$VoucherNumber",
                  VoucherDate: "$VoucherDate",
                  Ref: "$Ref",
                },
                voucherId: { $first: "$voucherId" },
                voucherType: { $first: "$VoucherType" },
                debit: { $sum: "$Debit" },
                credit: { $sum: "$Credit" },
                narration: { $first: "$Narration" },
              },
            },
            {
              $project: {
                _id: 0,
                clientId: {
                  $convert: {
                    input: "$_id.Client",
                    to: "string",
                    onError: "",
                    onNull: "",
                  },
                },
                voucherId: 1,
                voucherNo: "$_id.VoucherNumber",
                voucherType: 1,
                date: {
                  $convert: {
                    input: "$_id.VoucherDate",
                    to: "string",
                    onError: "",
                    onNull: "",
                  },
                },
                refNo: "$_id.Ref",
                narration: 1,
                debit: 1,
                credit: 1,
              },
            },
            { $sort: { date: 1, voucherNo: 1 } },
          ],
          { allowDiskUse: true },
        )
        .toArray();
    });
  }

  async findSalesFlowRefs(keys = []) {
    const list = [
      ...new Set(keys.map((k) => text(k)).filter(Boolean)),
    ].filter((k) => k !== "Advance" && k !== "UnRealized");
    if (!list.length) return new Map();

    const [salesInvoices, openingDocs] = await Promise.all([
      SalesInvoice.collection
        .find(
          {
            $or: [
              { SalesInvoice: { $in: list } },
              { SalesFlowRef: { $in: list } },
            ],
          },
          { projection: { SalesInvoice: 1, SalesFlowRef: 1 } },
        )
        .toArray(),
      InvoiceOpening.collection
        .find({}, { projection: { InvoiceData: 1 } })
        .limit(5)
        .toArray(),
    ]);

    const map = new Map();
    for (const inv of salesInvoices) {
      const flow = text(inv.SalesFlowRef);
      if (inv.SalesInvoice && flow) map.set(String(inv.SalesInvoice), flow);
      if (flow) map.set(flow, flow);
    }
    for (const doc of openingDocs) {
      for (const line of doc.InvoiceData || []) {
        const invoiceNo = text(line.Invoice || line.SalesInvoice);
        const flow = text(line.SalesFlowRef);
        if (invoiceNo && flow) map.set(invoiceNo, flow);
        if (flow) map.set(flow, flow);
      }
    }
    return map;
  }
}

export const dayBefore = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

export const textOf = text;
export const vendorWiseClientLedgerRepository =
  new VendorWiseClientLedgerRepository();
