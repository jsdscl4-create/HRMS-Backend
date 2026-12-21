import mongoose from "mongoose";
import {
  clientAgingLedgerAgingStart,
  clientAgingLedgerPostedStatuses,
} from "../../../../constants/ClientAgingLedger.constants.js";
import { invoicePaymentAgingPendingReceiptStatuses } from "../../../../constants/InvoicePaymentAging.constants.js";
import { Voucher } from "../../../../model/voucher.model.js";
import {
  asNum,
  loadByIds,
  oidList,
  storeMatch,
} from "../../../../utils/reportLookups.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { InvoiceOpening } from "../../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { PaymentReceived } from "../../../transactions/paymentReceived/paymentReceived.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { InvoicePaymentAgingRepository } from "../../salesReports/invoicePaymentAging/invoicePaymentAging.repository.js";
import { loadKnockoffPool } from "./clientAgingLedger.knockoffPool.js";
import {
  ClientLedgerRepository,
  voucherDateRange,
} from "../clientLedger/clientLedger.repository.js";

const text = (value) => String(value ?? "").trim();

const num = (field) => ({
  $convert: {
    input: { $ifNull: [field, 0] },
    to: "double",
    onError: 0,
    onNull: 0,
  },
});

/**
 * Voucher line store, exactly as the old report read it: `store` first, `Store`
 * when `store` is null, blank or "0". A line with no `store` field at all has
 * no department (its `Store` is ignored).
 */
const voucherLineStore = {
  $let: {
    vars: {
      lower: "$VoucharData.store",
      upper: { $ifNull: ["$VoucharData.Store", ""] },
    },
    in: {
      $toString: {
        $switch: {
          branches: [
            { case: { $eq: [{ $type: "$$lower" }, "missing"] }, then: "" },
            {
              case: { $in: [{ $ifNull: ["$$lower", ""] }, ["", "0"]] },
              then: "$$upper",
            },
          ],
          default: "$$lower",
        },
      },
    },
  },
};

/** When `values` is null/empty → any non-blank Client (avoids multi-thousand `$in`). */
const clientLines = (values) => {
  if (!values || !values.length) {
    return {
      "VoucharData.Client": { $exists: true, $nin: [null, ""] },
    };
  }
  return { "VoucharData.Client": { $in: values } };
};

const receiptClientLines = (values) => {
  if (!values || !values.length) {
    return { "ReciptData.Client": { $exists: true, $nin: [null, ""] } };
  }
  return { "ReciptData.Client": { $in: values } };
};

export class ClientAgingLedgerRepository {
  chequeRepo = new InvoicePaymentAgingRepository();
  ledgerRepo = new ClientLedgerRepository();

  /**
   * Customers + distributors for the report.
   * id → { name, code }, limited to `ids` when given.
   */
  async findParties(ids = []) {
    const filter = ids.length ? { _id: { $in: oidList(ids) } } : {};
    const [customers, distributors] = await Promise.all([
      Customer.collection
        .find(filter)
        .project({ CutomerName: 1, code: 1, SalesFlowRef: 1 })
        .toArray(),
      Distributor.collection
        .find(filter)
        .project({ DistrbutorName: 1, OldCode: 1, DistrbutorSystemCode: 1 })
        .toArray(),
    ]);
    const parties = new Map();
    for (const doc of customers) {
      parties.set(String(doc._id), {
        name: doc.CutomerName || "",
        code: doc.code || doc.SalesFlowRef || "",
      });
    }
    for (const doc of distributors) {
      parties.set(String(doc._id), {
        name: doc.DistrbutorName || "",
        code: doc.OldCode || doc.DistrbutorSystemCode || "",
      });
    }
    return parties;
  }

  /** @deprecated Use findParties — kept for callers that still expect the old name. */
  findDistributors(ids = []) {
    return this.findParties(ids);
  }

  async findStoreNames(storeIds) {
    const ids = new Map();
    for (const id of storeIds) {
      const objectId = oidList([id]).find((value) => typeof value !== "string");
      if (objectId) ids.set(String(id), objectId);
    }
    const stores = await loadByIds(
      mongoose.connection.db,
      "stores",
      ids,
      { StoreName: 1, code: 1 },
    );
    return new Map(
      [...stores].map(([id, doc]) => [id, doc.StoreName || doc.code || id]),
    );
  }

  /** Open posted customer sales invoices from the aging start to `endDate`. */
  async findSalesInvoices({ endDate, stores, clients }) {
    const clientValues = clients.length ? oidList(clients) : null;
    const docs = await SalesInvoice.collection
      .find({
        SalesInvoiceDate: {
          $gte: clientAgingLedgerAgingStart,
          $lte: String(endDate),
        },
        PostStatus: { $in: [true, "true"] },
        ...storeMatch(stores),
        ...(clientValues ? { Client: { $in: clientValues } } : {}),
      })
      .project({
        SalesInvoice: 1,
        SalesFlowRef: 1,
        Client: 1,
        Store: 1,
        TotalAmount: 1,
        RecivedAmount: 1,
        RemainingAmount: 1,
      })
      .toArray();

    const rows = [];
    for (const doc of docs) {
      const total = asNum(doc.TotalAmount);
      const received = asNum(doc.RecivedAmount);
      if (total === received) continue;
      const remainingMissing = doc.RemainingAmount == null;
      const remaining = remainingMissing
        ? total - received
        : asNum(doc.RemainingAmount);
      rows.push({
        clientId: text(doc.Client),
        storeId: text(doc.Store),
        remaining,
        remainingMissing,
        refs: [
          ...new Set(
            [text(doc.SalesFlowRef), text(doc.SalesInvoice)].filter(Boolean),
          ),
        ],
      });
    }
    return rows;
  }

  /** Open posted distributor invoices from the aging start to `endDate`. */
  async findDistributorInvoices({ endDate, stores, clients }) {
    const clientValues = clients.length ? oidList(clients) : null;
    const docs = await DistrbutorInvoice.collection
      .find({
        InvoiceDate: {
          $gte: clientAgingLedgerAgingStart,
          $lte: String(endDate),
        },
        PostStatus: { $in: clientAgingLedgerPostedStatuses },
        ...storeMatch(stores),
        ...(clientValues ? { Distrbutor: { $in: clientValues } } : {}),
      })
      .project({
        DitributorInvoiceCode: 1,
        Distrbutor: 1,
        Store: 1,
        TotalAmount: 1,
        RecivedAmount: 1,
        Remaining: 1,
      })
      .toArray();

    const rows = [];
    for (const doc of docs) {
      const total = asNum(doc.TotalAmount);
      const received = asNum(doc.RecivedAmount);
      if (total === received) continue;
      const code = text(doc.DitributorInvoiceCode);
      rows.push({
        clientId: text(doc.Distrbutor),
        storeId: text(doc.Store),
        remaining: doc.Remaining != null ? asNum(doc.Remaining) : total - received,
        remainingMissing: doc.Remaining == null,
        refs: code ? [code] : [],
      });
    }
    return rows;
  }

  /** Open invoice-opening lines dated from the aging start to `endDate`. */
  async findOpeningInvoices({ endDate, stores }) {
    const storeSet = new Set(stores.map(text).filter(Boolean));
    const docs = await InvoiceOpening.collection
      .aggregate(
        [
          { $match: { softDelete: { $ne: true } } },
          { $project: { InvoiceData: 1 } },
          { $unwind: "$InvoiceData" },
          {
            $addFields: {
              _dateRaw: {
                $ifNull: [
                  "$InvoiceData.date",
                  {
                    $ifNull: [
                      "$InvoiceData.Date",
                      "$InvoiceData.InvoiceDate",
                    ],
                  },
                ],
              },
            },
          },
          {
            $addFields: {
              _dateStr: {
                $substrBytes: [
                  {
                    $cond: [
                      { $eq: [{ $type: "$_dateRaw" }, "date"] },
                      {
                        $dateToString: {
                          format: "%Y-%m-%d",
                          date: "$_dateRaw",
                        },
                      },
                      { $toString: { $ifNull: ["$_dateRaw", ""] } },
                    ],
                  },
                  0,
                  10,
                ],
              },
              _total: {
                $convert: {
                  input: {
                    $ifNull: [
                      "$InvoiceData.Amount",
                      "$InvoiceData.TotalAmount",
                    ],
                  },
                  to: "double",
                  onError: 0,
                  onNull: 0,
                },
              },
              _received: {
                $convert: {
                  input: {
                    $ifNull: [
                      "$InvoiceData.RecivedAmount",
                      {
                        $ifNull: [
                          "$InvoiceData.ReceivedAmount",
                          "$InvoiceData.receivedAmount",
                        ],
                      },
                    ],
                  },
                  to: "double",
                  onError: 0,
                  onNull: 0,
                },
              },
            },
          },
          {
            $match: {
              _dateStr: {
                $gte: clientAgingLedgerAgingStart,
                $lte: String(endDate),
              },
              $expr: { $ne: ["$_total", "$_received"] },
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();

    const rows = [];
    for (const doc of docs) {
      const line = doc.InvoiceData || {};
      const storeId = text(line.Store);
      if (storeId && storeSet.size && !storeSet.has(storeId)) continue;
      const total = asNum(doc._total);
      const received = asNum(doc._received);
      const invoice = text(line.Invoice || line.invoice);
      rows.push({
        clientId: text(line.Client),
        storeId,
        remaining: asNum(
          line.RemaingAmount ?? line.RemainingAmount ?? total - received,
        ),
        remainingMissing:
          (line.RemaingAmount == null || line.RemaingAmount === "") &&
          (line.RemainingAmount == null || line.RemainingAmount === ""),
        refs: [
          ...new Set(
            [invoice, text(line.SalesInvoice), text(line.SalesFlowRef)].filter(
              Boolean,
            ),
          ),
        ],
      });
    }
    return rows;
  }

  /** Cheques received but not realised yet: ref → (id → { amount }). */
  findUnusedCheques(refs) {
    return this.chequeRepo.findUnusedCheques(refs);
  }

  /** Opening balance document in force on `startDate` plus its client lines. */
  async findOpening(startDate) {
    const opening = await this.ledgerRepo.findOpeningForStart(startDate);
    return {
      openingStart: opening?.DateStart || null,
      lines: Array.isArray(opening?.ClientData) ? opening.ClientData : [],
    };
  }

  /** Net Debit/Credit per client + store, vouchers from `from` to `to`. */
  async sumVoucherLedger({ from, to, clientValues }) {
    const matchClient = clientLines(clientValues);
    const rows = await Voucher.collection
      .aggregate(
        [
          {
            $match: {
              ...voucherDateRange(from, to),
              ...matchClient,
            },
          },
          { $unwind: "$VoucharData" },
          { $match: matchClient },
          {
            $group: {
              _id: {
                client: { $toString: "$VoucharData.Client" },
                store: voucherLineStore,
              },
              debit: { $sum: num("$VoucharData.Debit") },
              credit: { $sum: num("$VoucharData.Credit") },
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();
    return rows.map((row) => ({
      clientId: row._id.client,
      storeId: row._id.store,
      debit: asNum(row.debit),
      credit: asNum(row.credit),
    }));
  }

  /**
   * One voucher pass covering both ledger and aging-scan windows.
   * `scanFrom` should be ≤ `ledgerFrom` (aging start ≤ period opening).
   */
  async sumVoucherLedgerSplit({ ledgerFrom, scanFrom, to, clientValues }) {
    const matchClient = clientLines(clientValues);
    const earliest =
      String(scanFrom || "") <= String(ledgerFrom || "")
        ? scanFrom
        : ledgerFrom;
    const ledgerDay = String(ledgerFrom || "").slice(0, 10);
    const rows = await Voucher.collection
      .aggregate(
        [
          {
            $match: {
              ...voucherDateRange(earliest, to),
              ...matchClient,
            },
          },
          { $unwind: "$VoucharData" },
          { $match: matchClient },
          {
            $group: {
              _id: {
                client: { $toString: "$VoucharData.Client" },
                store: voucherLineStore,
              },
              scanDebit: { $sum: num("$VoucharData.Debit") },
              scanCredit: { $sum: num("$VoucharData.Credit") },
              ledgerDebit: {
                $sum: {
                  $cond: [
                    {
                      $gte: [
                        {
                          $substrBytes: [
                            { $toString: { $ifNull: ["$VoucherDate", ""] } },
                            0,
                            10,
                          ],
                        },
                        ledgerDay,
                      ],
                    },
                    num("$VoucharData.Debit"),
                    0,
                  ],
                },
              },
              ledgerCredit: {
                $sum: {
                  $cond: [
                    {
                      $gte: [
                        {
                          $substrBytes: [
                            { $toString: { $ifNull: ["$VoucherDate", ""] } },
                            0,
                            10,
                          ],
                        },
                        ledgerDay,
                      ],
                    },
                    num("$VoucharData.Credit"),
                    0,
                  ],
                },
              },
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();

    const ledger = [];
    const scan = [];
    for (const row of rows) {
      const base = {
        clientId: row._id.client,
        storeId: row._id.store,
      };
      scan.push({
        ...base,
        debit: asNum(row.scanDebit),
        credit: asNum(row.scanCredit),
      });
      const ledgerDebit = asNum(row.ledgerDebit);
      const ledgerCredit = asNum(row.ledgerCredit);
      if (ledgerDebit || ledgerCredit) {
        ledger.push({
          ...base,
          debit: ledgerDebit,
          credit: ledgerCredit,
        });
      }
    }
    return { ledger, scan };
  }

  /** Knockoff pool lines (see knockoffPool.js): [{ clientId, storeId, open }]. */
  findKnockoffPool(partyIds) {
    return loadKnockoffPool(partyIds);
  }

  /**
   * Credit − Remain over EVERY credit line up to `endDate`, per client + store.
   * Only decides which clients get a row (the old report listed any client with
   * a figure here); the Knockoff column itself comes from the pool.
   */
  async sumCreditBalance({ endDate, clientValues }) {
    const matchClient = clientLines(clientValues);
    const rows = await Voucher.collection
      .aggregate(
        [
          {
            $match: {
              ...voucherDateRange(undefined, endDate),
              ...matchClient,
            },
          },
          { $unwind: "$VoucharData" },
          { $match: matchClient },
          {
            $project: {
              client: { $toString: "$VoucharData.Client" },
              store: voucherLineStore,
              credit: num("$VoucharData.Credit"),
              remain: num("$VoucharData.Remain"),
            },
          },
          { $match: { credit: { $gt: 0 } } },
          {
            $group: {
              _id: { client: "$client", store: "$store" },
              open: { $sum: { $subtract: ["$credit", "$remain"] } },
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();
    return rows.map((row) => ({
      clientId: row._id.client,
      storeId: row._id.store,
      open: asNum(row.open),
    }));
  }

  /** Receipts still pending realisation in the period, per client + store. */
  async sumPendingReceipts({ startDate, endDate, clientValues }) {
    const lines = receiptClientLines(clientValues);
    const rows = await PaymentReceived.collection
      .aggregate(
        [
          {
            $match: {
              status: { $in: invoicePaymentAgingPendingReceiptStatuses },
              ReciptDate: { $gte: String(startDate), $lte: String(endDate) },
              ...lines,
            },
          },
          { $unwind: "$ReciptData" },
          { $match: lines },
          {
            $group: {
              _id: {
                client: { $toString: "$ReciptData.Client" },
                store: { $toString: { $ifNull: ["$ReciptData.store", ""] } },
              },
              credit: { $sum: num("$ReciptData.Credit") },
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();
    return rows.map((row) => ({
      clientId: row._id.client,
      storeId: row._id.store,
      credit: asNum(row.credit),
    }));
  }
}
