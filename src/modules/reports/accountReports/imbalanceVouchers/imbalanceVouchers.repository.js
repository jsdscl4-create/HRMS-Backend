import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import {
  matchVoucherDateDayStages,
  utcDayEnd,
  utcDayStart,
} from "../../../setups/openings/yearEnd/yearEnd.dates.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const AGG = { allowDiskUse: true };

const text = (value) => String(value ?? "").trim();

const oidList = (ids = []) => {
  const out = [];
  for (const id of ids) {
    const str = text(id);
    if (!/^[a-fA-F0-9]{24}$/.test(str)) continue;
    try {
      out.push(new mongoose.Types.ObjectId(str));
    } catch {
      /* skip */
    }
  }
  return out;
};

const toAmountExpr = (fieldPath) => voucherAmountExpr({
      $replaceAll: {
        // Trim spaces — values like "2278.86 " fail $convert and become 0.
        input: {
          $trim: {
            input: { $toString: { $ifNull: [fieldPath, "0"] } },
          },
        },
        find: ",",
        replacement: "",
      },
    });

const lineAmountSum = (field) => ({
  $sum: {
    $map: {
      input: { $ifNull: ["$VoucharData", []] },
      as: "line",
      in: toAmountExpr(`$$line.${field}`),
    },
  },
});

export const textOf = text;

export class ImbalanceVouchersRepository {
  async findStores() {
    return Store.collection
      .find(
        { softDelete: mongoose.trusted({ $ne: true }) },
        { projection: { StoreName: 1, code: 1 } },
      )
      .sort({ StoreName: 1 })
      .toArray();
  }

  async findStoresByIds(ids = []) {
    const list = oidList(ids);
    if (!list.length) return [];
    return Store.collection
      .find({ _id: { $in: list } }, { projection: { StoreName: 1, code: 1 } })
      .toArray();
  }

  buildMatch({ startDate, endDate, voucherType, storeId, storeIds }) {
    // Most VoucherDate values are YYYY-MM-DD strings; a few are BSON Date.
    // Lexicographic string range works for YYYY-MM-DD; also keep Date bounds.
    const fromDate = utcDayStart(startDate);
    const toDate = utcDayEnd(endDate);
    const match = {
      $or: [
        { VoucherDate: { $gte: String(startDate), $lte: String(endDate) } },
        ...(fromDate && toDate
          ? [{ VoucherDate: { $gte: fromDate, $lte: toDate } }]
          : []),
      ],
    };
    // DB stores mixed case (Pr, SL, CR…) — match type case-insensitively.
    const typeKey = text(voucherType).toUpperCase();
    if (typeKey) {
      match.$expr = {
        $eq: [
          { $toUpper: { $ifNull: ["$VoucherType", ""] } },
          typeKey,
        ],
      };
    }
    const scoped = Array.isArray(storeIds) && storeIds.length
      ? storeIds
      : storeId
        ? [storeId]
        : [];
    const scopedIds = scoped.filter((id) => /^[a-fA-F0-9]{24}$/.test(String(id)));
    if (scopedIds.length) {
      match["VoucharData.store"] = {
        $in: oidList(scopedIds),
      };
    }
    return match;
  }

  async aggregateImbalanced({
    startDate,
    endDate,
    voucherType,
    storeId,
    storeIds,
    search = "",
    page = 1,
    limit = 100,
    sortBy = "voucherDate",
    sortDir = "asc",
    forExport = false,
    exportCap = 5000,
  }) {
    const match = this.buildMatch({
      startDate,
      endDate,
      voucherType,
      storeIds,
      storeId,
    });

    const sortFieldMap = {
      voucherDate: "voucherDateRaw",
      voucherNumber: "voucherNumber",
      voucherType: "voucherType",
      debitSum: "debitSum",
      creditSum: "creditSum",
      difference: "difference",
      lineCount: "lineCount",
    };
    const sortKey = sortFieldMap[sortBy] || "voucherDateRaw";
    const dir = sortDir === "desc" ? -1 : 1;

    const pipeline = [
      { $match: match },
      ...matchVoucherDateDayStages(startDate, endDate),
      {
        $addFields: {
          // Sum Debit lines + sum Credit lines from VoucharData[]
          debitSum: { $round: [lineAmountSum("Debit"), 2] },
          creditSum: { $round: [lineAmountSum("Credit"), 2] },
          lineCount: { $size: { $ifNull: ["$VoucharData", []] } },
          storeIds: {
            $setUnion: [
              {
                $map: {
                  input: { $ifNull: ["$VoucharData", []] },
                  as: "line",
                  in: "$$line.store",
                },
              },
              [],
            ],
          },
        },
      },
      {
        $addFields: {
          difference: {
            $round: [{ $abs: { $subtract: ["$debitSum", "$creditSum"] } }, 2],
          },
          voucherDateRaw: "$_voucherDay",
          voucherNumber: "$VoucherNumber",
          voucherType: "$VoucherType",
        },
      },
      // |sum(VoucharData.Debit) - sum(VoucharData.Credit)| >= 1
      {
        $match: {
          $expr: { $gte: ["$difference", 1] },
        },
      },
    ];

    const needle = text(search).toLowerCase();
    if (needle) {
      pipeline.push({
        $match: {
          $expr: {
            $gt: [
              {
                $size: {
                  $filter: {
                    input: [
                      { $toLower: { $ifNull: ["$voucherNumber", ""] } },
                      { $toLower: { $ifNull: ["$voucherType", ""] } },
                    ],
                    as: "t",
                    cond: {
                      $gte: [{ $indexOfCP: ["$$t", needle] }, 0],
                    },
                  },
                },
              },
              0,
            ],
          },
        },
      });
    }

    pipeline.push({
      $project: {
        _id: 1,
        voucherNumber: 1,
        voucherType: 1,
        voucherDateRaw: 1,
        debitSum: { $round: ["$debitSum", 2] },
        creditSum: { $round: ["$creditSum", 2] },
        difference: 1,
        lineCount: 1,
        storeIds: 1,
      },
    });

    const skip = Math.max(0, (Number(page) - 1) * Number(limit));
    const take = forExport ? Number(exportCap) : Number(limit);

    pipeline.push({
      $facet: {
        rows: [
          { $sort: { [sortKey]: dir, voucherNumber: 1 } },
          ...(forExport ? [] : [{ $skip: skip }]),
          { $limit: take },
        ],
        total: [{ $count: "count" }],
        totals: [
          {
            $group: {
              _id: null,
              debitSum: { $sum: "$debitSum" },
              creditSum: { $sum: "$creditSum" },
              difference: { $sum: "$difference" },
              vouchers: { $sum: 1 },
            },
          },
        ],
      },
    });

    const [facet] = await Voucher.collection.aggregate(pipeline, AGG).toArray();
    const rows = facet?.rows || [];
    const total = Number(facet?.total?.[0]?.count || 0);
    const totalsDoc = facet?.totals?.[0] || {};
    return {
      rows,
      total,
      totals: {
        debitSum: Number(totalsDoc.debitSum || 0),
        creditSum: Number(totalsDoc.creditSum || 0),
        difference: Number(totalsDoc.difference || 0),
        vouchers: Number(totalsDoc.vouchers || 0),
      },
    };
  }
}
