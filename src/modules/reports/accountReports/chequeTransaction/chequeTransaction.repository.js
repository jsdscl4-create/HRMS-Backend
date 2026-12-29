import mongoose from "mongoose";
import {
  chequeTransactionCollections,
  normalizeChequeStatus,
} from "../../../../constants/ChequeTransaction.constants.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { OpeningInventory } from "../../../setups/openings/openingInventory/openingInventory.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const text = (value) => String(value ?? "").trim();

const numExpr = (field) => voucherAmountExpr(field);

const stringExpr = (field) => ({
  $trim: {
    input: {
      $convert: {
        input: {
          $cond: [
            { $isArray: field },
            {
              $reduce: {
                input: field,
                initialValue: "",
                in: {
                  $concat: [
                    "$$value",
                    { $cond: [{ $eq: ["$$value", ""] }, "", ", "] },
                    {
                      $convert: {
                        input: "$$this",
                        to: "string",
                        onError: "",
                        onNull: "",
                      },
                    },
                  ],
                },
              },
            },
            field,
          ],
        },
        to: "string",
        onError: "",
        onNull: "",
      },
    },
  },
});

/** Group date field expression — tolerate RealizeDate / RealizationDate. */
const groupDateExpr = (dateType) => {
  if (dateType === "RealizeDate") {
    return {
      $let: {
        vars: {
          gRealize: stringExpr("$grouped.RealizeDate"),
          gRealization: stringExpr("$grouped.RealizationDate"),
          iRealize: {
            $trim: {
              input: {
                $convert: {
                  input: { $arrayElemAt: ["$grouped.items.RealizeDate", 0] },
                  to: "string",
                  onError: "",
                  onNull: "",
                },
              },
            },
          },
        },
        in: {
          $cond: [
            { $gt: [{ $strLenCP: "$$gRealize" }, 0] },
            "$$gRealize",
            {
              $cond: [
                { $gt: [{ $strLenCP: "$$gRealization" }, 0] },
                "$$gRealization",
                "$$iRealize",
              ],
            },
          ],
        },
      },
    };
  }
  if (dateType === "DepositOrReturn") {
    return stringExpr("$grouped.DepositOrReturn");
  }
  if (dateType === "RecOrRejectDate") {
    return stringExpr("$grouped.RecOrRejectDate");
  }
  return stringExpr("$ChqDate");
};

const docDateMatch = (dateType, startDate, endDate) => {
  if (dateType === "ChqDate") {
    return { ChqDate: { $gte: startDate, $lte: endDate } };
  }
  if (dateType === "RealizeDate") {
    return {
      $or: [
        { "grouped.RealizeDate": { $gte: startDate, $lte: endDate } },
        { "grouped.RealizationDate": { $gte: startDate, $lte: endDate } },
        { "grouped.items.RealizeDate": { $gte: startDate, $lte: endDate } },
      ],
    };
  }
  if (dateType === "DepositOrReturn") {
    return {
      "grouped.DepositOrReturn": {
        $gte: startDate,
        $lte: endDate,
        $ne: "",
        $exists: true,
      },
    };
  }
  if (dateType === "RecOrRejectDate") {
    return {
      "grouped.RecOrRejectDate": { $gte: startDate, $lte: endDate },
    };
  }
  return { ChqDate: { $gte: startDate, $lte: endDate } };
};

let indexesReady = false;

export class ChequeTransactionRepository {
  async ensureIndexes() {
    if (indexesReady) return;
    const db = mongoose.connection.db;
    try {
      await Promise.all(
        chequeTransactionCollections.map(async (name) => {
          const col = db.collection(name);
          await Promise.all([
            col.createIndex({ ChqDate: 1 }),
            col.createIndex({ "grouped.RealizeDate": 1 }),
            col.createIndex({ "grouped.RecOrRejectDate": 1 }),
            col.createIndex({ "grouped.DepositOrReturn": 1 }),
            col.createIndex({ Customer: 1, ChqDate: 1 }),
            col.createIndex({ Store: 1, ChqDate: 1 }),
          ]);
        }),
      );
      await SalesInvoice.collection.createIndex({ SalesInvoice: 1 });
    } catch {
      // Index create may race.
    }
    indexesReady = true;
  }

  async findStores() {
    return Store.collection
      .find({ softDelete: { $ne: true } }, { projection: { StoreName: 1 } })
      .sort({ StoreName: 1 })
      .toArray();
  }

  async findYears() {
    return OpeningInventory.find({
      softDelete: mongoose.trusted({ $ne: true }),
    })
      .select("DateStart DateEnd Status")
      .sort({ _id: -1 })
      .lean();
  }

  /**
   * Flatten cheque docs → one row per (group × item).
   * Intentional fix: for non-ChqDate types, keep only groups whose date is in range.
   */
  async findRawLines({ startDate, endDate, dateType }) {
    const db = mongoose.connection.db;
    const match = docDateMatch(dateType, startDate, endDate);
    const groupDate = groupDateExpr(dateType);

    const pipeline = [
      { $match: match },
      {
        $addFields: {
          grouped: {
            $cond: [
              { $isArray: "$grouped" },
              "$grouped",
              {
                $cond: [
                  { $ifNull: ["$grouped", false] },
                  ["$grouped"],
                  [],
                ],
              },
            ],
          },
        },
      },
      { $unwind: { path: "$grouped", preserveNullAndEmptyArrays: false } },
      ...(dateType === "ChqDate"
        ? []
        : [
            {
              $addFields: { _groupDate: groupDate },
            },
            {
              $match: {
                _groupDate: {
                  $gte: startDate,
                  $lte: endDate,
                  $ne: "",
                },
              },
            },
          ]),
      {
        $addFields: {
          "grouped.items": {
            $cond: [
              { $isArray: "$grouped.items" },
              "$grouped.items",
              {
                $cond: [
                  { $ifNull: ["$grouped.items", false] },
                  ["$grouped.items"],
                  [],
                ],
              },
            ],
          },
        },
      },
      { $unwind: { path: "$grouped.items", preserveNullAndEmptyArrays: false } },
      {
        $project: {
          _id: 0,
          docId: { $toString: "$_id" },
          rcvdCode: {
            $ifNull: ["$code", { $ifNull: ["$Code1", ""] }],
          },
          customerId: {
            $convert: {
              input: "$Customer",
              to: "string",
              onError: "",
              onNull: "",
            },
          },
          // Old ChqTransictionReportPopup resolveStoreName:
          // item.StoreId || item.Store || invoice.Store — NEVER document Store.
          // Falling back to "$Store" wrongly tagged unresolved lines as CBL02/NFLFSD
          // and dropped them from a CBL01 filter (97 → 83, −11,832).
          storeId: {
            $convert: {
              input: {
                $ifNull: [
                  "$grouped.items.StoreId",
                  { $ifNull: ["$grouped.items.Store", ""] },
                ],
              },
              to: "string",
              onError: "",
              onNull: "",
            },
          },
          chqNumber: {
            $convert: {
              input: { $ifNull: ["$grouped.chq", "$grouped.items.chq"] },
              to: "string",
              onError: "",
              onNull: "",
            },
          },
          invoice: stringExpr("$grouped.items.Invoice"),
          amount: numExpr("$grouped.items.Amount"),
          // Deposit / main bank (usually COA id) — NOT the BANK column source.
          mainBankId: {
            $convert: {
              input: { $ifNull: ["$grouped.Bank", ""] },
              to: "string",
              onError: "",
              onNull: "",
            },
          },
          // Cheque bank name fields from the line item (Chq Add). Prefer later in JS.
          itemBankName: stringExpr("$grouped.items.BankName"),
          itemBankNameAlt: stringExpr("$grouped.items.bankName"),
          itemBank: stringExpr("$grouped.items.Bank"),
          itemBankAlt: stringExpr("$grouped.items.bank"),
          itemChequeBank: stringExpr("$grouped.items.ChequeBank"),
          itemChequeBankAlt: stringExpr("$grouped.items.chequeBank"),
          groupStatus: {
            $ifNull: [
              "$grouped.status",
              { $ifNull: ["$grouped.staus", ""] },
            ],
          },
          itemStatus: {
            $ifNull: [
              "$grouped.items.staus",
              { $ifNull: ["$grouped.items.status", ""] },
            ],
          },
          chqDate: stringExpr("$ChqDate"),
          // Prefer stored RecOrRejectDate; else ChqDate so Received Date is not blank
          recOrRejectDate: {
            $let: {
              vars: {
                raw: stringExpr("$grouped.RecOrRejectDate"),
                chq: stringExpr("$ChqDate"),
              },
              in: {
                $cond: [
                  { $gt: [{ $strLenCP: "$$raw" }, 0] },
                  "$$raw",
                  "$$chq",
                ],
              },
            },
          },
          depositOrReturnDate: stringExpr("$grouped.DepositOrReturn"),
          realizeDateRaw: {
            $let: {
              vars: {
                g1: stringExpr("$grouped.RealizeDate"),
                g2: stringExpr("$grouped.RealizationDate"),
                i1: stringExpr("$grouped.items.RealizeDate"),
                i2: stringExpr("$grouped.items.RealizationDate"),
              },
              in: {
                $cond: [
                  { $gt: [{ $strLenCP: "$$g1" }, 0] },
                  "$$g1",
                  {
                    $cond: [
                      { $gt: [{ $strLenCP: "$$g2" }, 0] },
                      "$$g2",
                      {
                        $cond: [
                          { $gt: [{ $strLenCP: "$$i1" }, 0] },
                          "$$i1",
                          "$$i2",
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          },
          remarks: stringExpr({
            $ifNull: ["$grouped.items.Remarks", "$Remarks"],
          }),
        },
      },
    ];

    const rows = [];
    for (const name of chequeTransactionCollections) {
      try {
        const batch = await db
          .collection(name)
          .aggregate(pipeline, { allowDiskUse: true })
          .toArray();
        rows.push(...batch);
      } catch {
        // Collection may not exist.
      }
    }

    return rows.map((row) => {
      // Old popup: item.staus || item.status || groupedStatus (line first).
      const status = normalizeChequeStatus(
        row.itemStatus || row.groupStatus || "Pending",
      );
      const chqDate = text(row.chqDate).slice(0, 10);
      const realizeRaw = text(row.realizeDateRaw).slice(0, 10);
      // BANK column = cheque bank name only (never deposit group.Bank / COA).
      const chequeBank =
        text(row.itemBankName) ||
        text(row.itemBankNameAlt) ||
        text(row.itemBank) ||
        text(row.itemBankAlt) ||
        text(row.itemChequeBank) ||
        text(row.itemChequeBankAlt) ||
        "";
      return {
        docId: text(row.docId),
        rcvdCode: text(row.rcvdCode),
        customerId: text(row.customerId),
        storeId: text(row.storeId),
        chqNumber: text(row.chqNumber),
        invoice: text(row.invoice),
        amount: Number(row.amount) || 0,
        bankId: text(row.mainBankId),
        bankNameRaw: chequeBank,
        status,
        chqDate,
        recOrRejectDate: text(row.recOrRejectDate).slice(0, 10),
        depositOrReturnDate: text(row.depositOrReturnDate).slice(0, 10),
        realizeDate: realizeRaw || chqDate,
        remarks: text(row.remarks),
      };
    });
  }

  async loadLookups(lines = []) {
    const customerIds = new Set();
    const storeIds = new Set();
    const bankIds = new Set();
    const invoices = new Set();

    for (const line of lines) {
      if (line.customerId) customerIds.add(line.customerId);
      if (line.storeId && /^[a-fA-F0-9]{24}$/.test(line.storeId)) {
        storeIds.add(line.storeId);
      }
      if (line.bankId && /^[a-fA-F0-9]{24}$/.test(line.bankId)) {
        bankIds.add(line.bankId);
      }
      if (line.invoice) invoices.add(line.invoice);
    }

    const [customers, stores, accounts, salesInvoices] = await Promise.all([
      customerIds.size
        ? Customer.collection
            .find(
              { _id: { $in: oidList([...customerIds]) } },
              { projection: { CutomerName: 1, CustomerName: 1, code: 1 } },
            )
            .toArray()
        : [],
      storeIds.size
        ? Store.collection
            .find(
              { _id: { $in: oidList([...storeIds]) } },
              { projection: { StoreName: 1 } },
            )
            .toArray()
        : [],
      bankIds.size
        ? ChartOfAccount.collection
            .find(
              { _id: { $in: oidList([...bankIds]) } },
              { projection: { AccountName: 1, AccountCode: 1 } },
            )
            .toArray()
        : [],
      invoices.size
        ? SalesInvoice.collection
            .find(
              {
                $or: [
                  { SalesInvoice: { $in: [...invoices] } },
                  { SalesFlowRef: { $in: [...invoices] } },
                ],
              },
              {
                projection: {
                  SalesInvoice: 1,
                  SalesFlowRef: 1,
                  OrderBooker: 1,
                  Store: 1,
                  SalesInvoiceDate: 1,
                },
              },
            )
            .toArray()
        : [],
    ]);

    const bookerIds = new Set();
    for (const inv of salesInvoices) {
      const bookerId = text(inv.OrderBooker);
      if (bookerId && /^[a-fA-F0-9]{24}$/.test(bookerId)) {
        bookerIds.add(bookerId);
      }
      const invStore = text(inv.Store);
      if (invStore && /^[a-fA-F0-9]{24}$/.test(invStore)) {
        storeIds.add(invStore);
      }
    }

    const missingStores = [...storeIds].filter(
      (id) => !stores.some((doc) => String(doc._id) === id),
    );
    const extraStores = missingStores.length
      ? await Store.collection
          .find(
            { _id: { $in: oidList(missingStores) } },
            { projection: { StoreName: 1 } },
          )
          .toArray()
      : [];

    // Sales Invoice OrderBooker → Product-OrderBooker; also try distributor bookers.
    const bookerOidList = bookerIds.size ? oidList([...bookerIds]) : [];
    const [customerBookers, distributorBookers] = await Promise.all([
      bookerOidList.length
        ? OrderBooker.collection
            .find(
              { _id: { $in: bookerOidList } },
              { projection: { OrderBookerName: 1 } },
            )
            .toArray()
        : [],
      bookerOidList.length
        ? DistributorOrderBooker.collection
            .find(
              { _id: { $in: bookerOidList } },
              { projection: { OrderBookerName: 1 } },
            )
            .toArray()
        : [],
    ]);

    const toMap = (docs) => new Map(docs.map((doc) => [String(doc._id), doc]));
    const bookerById = new Map([
      ...toMap(distributorBookers),
      ...toMap(customerBookers),
    ]);
    const invoiceByNumber = new Map();
    for (const doc of salesInvoices) {
      const salesNo = text(doc.SalesInvoice);
      const flowRef = text(doc.SalesFlowRef);
      if (salesNo) invoiceByNumber.set(salesNo, doc);
      if (flowRef) invoiceByNumber.set(flowRef, doc);
    }

    return {
      customerById: toMap(customers),
      storeById: toMap([...stores, ...extraStores]),
      accountById: toMap(accounts),
      bookerById,
      invoiceByNumber,
    };
  }
}

export const textOf = text;
