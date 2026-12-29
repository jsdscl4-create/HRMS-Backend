import { oidList } from "../../../../utils/reportLookups.js";
import { Voucher } from "../../../../model/voucher.model.js";
import { City } from "../../../setups/distributorSetups/city/city.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { ClientOpening } from "../../../setups/openings/clientOpening/clientOpening.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const text = (value) => String(value ?? "").trim();

const numExpr = (field) => voucherAmountExpr(field);

/** Coerce mixed Ref/Narration types (string|number|array) to trimmed string. */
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
                    {
                      $cond: [{ $eq: ["$$value", ""] }, "", ", "],
                    },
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

const dayStart = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
};

const dayEnd = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
};

/** Match string and Date VoucherDate bounds (legacy string compare). */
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

export class BookerWiseLedgerRepository {
  async ensureIndexes() {
    if (indexesReady) return;
    try {
      await Promise.all([
        Distributor.collection.createIndex({ OrderBooker: 1 }),
        Voucher.collection.createIndex({ VoucherDate: 1 }),
        Voucher.collection.createIndex({
          VoucherDate: 1,
          "VoucharData.Client": 1,
        }),
        ClientOpening.collection.createIndex({ DateStart: 1, DateEnd: 1 }),
      ]);
    } catch {
      // Index create may race.
    }
    indexesReady = true;
  }

  async findBookerById(orderBookerId) {
    const ids = oidList([orderBookerId]);
    if (!ids.length) return null;
    return DistributorOrderBooker.collection.findOne(
      { _id: { $in: ids }, softDelete: { $ne: true } },
      { projection: { OrderBookerName: 1, code: 1 } },
    );
  }

  async findDistributorsByBooker(orderBookerId) {
    const ids = oidList([orderBookerId]);
    if (!ids.length) return [];
    return Distributor.collection
      .find(
        {
          OrderBooker: { $in: ids },
          softDelete: { $ne: true },
        },
        {
          projection: {
            DistrbutorName: 1,
            City: 1,
            DistrbutorSystemCode: 1,
            OldCode: 1,
          },
        },
      )
      .sort({ DistrbutorName: 1 })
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
   * Period / before voucher lines for clients, grouped by
   * (Client, VoucherNumber, VoucherDate) with summed Debit/Credit.
   */
  async findGroupedVoucherRows({ clientIds, dateFrom, dateTo }) {
    if (!clientIds?.length || !dateFrom || !dateTo) return [];
    const clientRefs = oidList(clientIds);
    if (!clientRefs.length) return [];

    const pipeline = [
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
        $project: {
          _id: 0,
          Client: "$VoucharData.Client",
          VoucherNumber: stringExpr("$VoucherNumber"),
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
          },
          debit: { $sum: "$Debit" },
          credit: { $sum: "$Credit" },
          refNo: { $first: "$Ref" },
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
          voucherNo: "$_id.VoucherNumber",
          date: {
            $convert: {
              input: "$_id.VoucherDate",
              to: "string",
              onError: "",
              onNull: "",
            },
          },
          debit: 1,
          credit: 1,
          refNo: 1,
          narration: 1,
        },
      },
      { $sort: { date: 1, voucherNo: 1 } },
    ];

    return Voucher.collection
      .aggregate(pipeline, { allowDiskUse: true })
      .toArray();
  }

  async findCitiesByIds(cityIds = []) {
    const ids = oidList(cityIds);
    if (!ids.length) return [];
    return City.collection
      .find({ _id: { $in: ids } }, { projection: { CityName: 1 } })
      .toArray();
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
