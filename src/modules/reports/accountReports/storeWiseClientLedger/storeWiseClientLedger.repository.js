import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { ClientOpening } from "../../../setups/openings/clientOpening/clientOpening.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";

const AGG = { allowDiskUse: true };

const text = (value) => String(value ?? "").trim();

export const toMatchIds = (ids = []) => {
  const out = [];
  for (const id of ids) {
    const str = text(id);
    if (!str) continue;
    out.push(str);
    if (mongoose.Types.ObjectId.isValid(str)) {
      try {
        out.push(new mongoose.Types.ObjectId(str));
      } catch {
        /* skip */
      }
    }
  }
  return out;
};

export const dayBefore = (dateStr) => {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

export const ledgerAmount = (path) => ({
  $convert: {
    input: {
      $replaceAll: {
        input: { $toString: { $ifNull: [path, "0"] } },
        find: ",",
        replacement: "",
      },
    },
    to: "double",
    onError: 0,
    onNull: 0,
  },
});

const voucherDateKey = {
  $substrBytes: [{ $toString: { $ifNull: ["$VoucherDate", ""] } }, 0, 10],
};

let indexesReady = false;

export class StoreWiseClientLedgerRepository {
  async ensureIndexes() {
    if (indexesReady) return;
    try {
      await Promise.all([
        Customer.collection.createIndex({ Store: 1 }),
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

  async findStore(storeId) {
    const ids = toMatchIds([storeId]);
    if (!ids.length) return null;
    return Store.collection.findOne(
      { _id: { $in: ids }, softDelete: { $ne: true } },
      { projection: { StoreName: 1, code: 1 } },
    );
  }

  async findCustomersByStore(storeId) {
    const ids = toMatchIds([storeId]);
    if (!ids.length) return [];
    return Customer.collection
      .find(
        {
          Store: { $in: ids },
          softDelete: { $ne: true },
        },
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
    return ClientOpening.collection.findOne(
      {
        softDelete: { $ne: true },
        DateStart: { $lte: day },
        DateEnd: { $gte: day },
      },
      {
        sort: { DateStart: -1 },
        projection: { DateStart: 1, ClientData: 1 },
      },
    );
  }

  /**
   * Compact debit/credit totals for a date window (Summary + Detail opening fold).
   * Split ranges outperform one year→endDate scan with $cond buckets.
   */
  async sumDebitCreditByClient({ from, to, clientMatchIds }) {
    if (!clientMatchIds.length || !from || !to || from > to) return [];
    return Voucher.collection
      .aggregate(
        [
          {
            $match: {
              softDelete: { $ne: true },
              VoucherDate: { $gte: String(from), $lte: String(to) },
              "VoucharData.Client": { $in: clientMatchIds },
            },
          },
          { $unwind: "$VoucharData" },
          { $match: { "VoucharData.Client": { $in: clientMatchIds } } },
          {
            $group: {
              _id: { $toString: "$VoucharData.Client" },
              debit: { $sum: ledgerAmount("$VoucharData.Debit") },
              credit: { $sum: ledgerAmount("$VoucharData.Credit") },
            },
          },
        ],
        AGG,
      )
      .toArray();
  }

  async sumBeforeByClient({ yearStart, before, clientMatchIds }) {
    return this.sumDebitCreditByClient({
      from: yearStart,
      to: before,
      clientMatchIds,
    });
  }

  async sumPeriodByClient({ startDate, endDate, clientMatchIds }) {
    return this.sumDebitCreditByClient({
      from: startDate,
      to: endDate,
      clientMatchIds,
    });
  }

  async findPeriodLines({ startDate, endDate, clientMatchIds }) {
    if (!clientMatchIds.length || !startDate || !endDate) return [];
    return Voucher.collection
      .aggregate(
        [
          {
            $match: {
              softDelete: { $ne: true },
              VoucherDate: { $gte: String(startDate), $lte: String(endDate) },
              "VoucharData.Client": { $in: clientMatchIds },
            },
          },
          { $unwind: "$VoucharData" },
          { $match: { "VoucharData.Client": { $in: clientMatchIds } } },
          {
            $project: {
              _id: 0,
              client: { $toString: "$VoucharData.Client" },
              date: voucherDateKey,
              voucherNo: "$VoucherNumber",
              ref: {
                $ifNull: ["$VoucharData.ClientRef2", "$VoucharData.Ref"],
              },
              narration: { $ifNull: ["$VoucharData.Narration", ""] },
              debit: ledgerAmount("$VoucharData.Debit"),
              credit: ledgerAmount("$VoucharData.Credit"),
              status: 1,
            },
          },
          { $sort: { client: 1, date: 1, voucherNo: 1 } },
        ],
        AGG,
      )
      .toArray();
  }
}

export const textOf = text;
