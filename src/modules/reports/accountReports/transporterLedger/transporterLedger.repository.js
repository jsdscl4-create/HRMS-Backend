import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { OrderDc } from "../../../distributor/deliveryChallan/deliveryChallan.model.js";
import { Transporter } from "../../../setups/distributorSetups/transporter/transporter.model.js";
import { TransporterOpening } from "../../../setups/openings/transporterOpening/transporterOpening.model.js";
import { voucherDateRange } from "../clientLedger/clientLedger.repository.js";
import { postedVoucherMatch } from "../../../../utils/postedVoucherMatch.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const AGG = { allowDiskUse: true };

const agg = (Model, pipeline) =>
  Model.collection.aggregate(pipeline, AGG).toArray();

export const toMatchIds = (ids = []) => {
  const out = [];
  for (const id of ids) {
    const str = String(id || "").trim();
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

const toAmountExpr = (fieldPath) => voucherAmountExpr({
      $replaceAll: {
        input: { $toString: { $ifNull: [fieldPath, "0"] } },
        find: ",",
        replacement: "",
      },
    });

export class TransporterLedgerRepository {
  async ensureIndexes() {
    try {
      await Voucher.collection.createIndex(
        { VoucherDate: 1, "VoucharData.Transporter": 1 },
        { background: true, name: "transporter_ledger_date_transporter" },
      );
    } catch {
      /* best-effort */
    }
  }

  async findTransporterById(transporterId) {
    const ids = toMatchIds([transporterId]);
    if (!ids.length) return null;
    return Transporter.collection.findOne(
      { _id: { $in: ids }, softDelete: { $ne: true } },
      { projection: { code: 1, TransporterName: 1, OldCode: 1 } },
    );
  }

  async findAllTransporters() {
    return Transporter.find({ ...notDeleted })
      .select({ code: 1, TransporterName: 1, OldCode: 1 })
      .sort({ TransporterName: 1 })
      .lean();
  }

  /**
   * FY opening covering startDate (legacy Transporter-Opening).
   * Fallback: latest DateStart ≤ startDate.
   */
  async findOpeningForStart(startDate) {
    const day = String(startDate || "").trim();
    if (!day) return null;

    // Use native collection — Mongoose sanitizeFilter casts softDelete $ne
    // as Boolean ("Invalid id (softDelete)").
    const covering = await TransporterOpening.collection.findOne(
      { DateStart: { $lte: day }, DateEnd: { $gte: day } },
      { sort: { DateStart: -1 } },
    );
    if (covering && covering.softDelete !== true) return covering;

    const fallback = await TransporterOpening.collection.findOne(
      { DateStart: { $lte: day } },
      { sort: { DateStart: -1 } },
    );
    if (fallback && fallback.softDelete !== true) return fallback;
    return null;
  }

  /**
   * Own-line Debit/Credit sums for transporter(s) from→to.
   * Pass transporterId for a single total, or transporterIds for grouped rows.
   * Prefer $in over $exists — legacy Transporter values are strings and
   * $exists/$ne null matches are unreliable on this path.
   */
  async findTransporterSums({
    from,
    to,
    transporterId = null,
    transporterIds = null,
  } = {}) {
    if (!from || !to || from > to) {
      return transporterId ? { Debit: 0, Credit: 0 } : [];
    }

    const single = Boolean(transporterId);
    const matchIds = single
      ? toMatchIds([transporterId])
      : toMatchIds(transporterIds || []);
    if (!matchIds.length) {
      return single ? { Debit: 0, Credit: 0 } : [];
    }

    const pipeline = [
      {
        $match: {
          ...voucherDateRange(from, to),
          ...postedVoucherMatch(),
          "VoucharData.Transporter": { $in: matchIds },
        },
      },
      {
        $addFields: {
          VoucharData: {
            $filter: {
              input: "$VoucharData",
              as: "vd",
              cond: { $in: ["$$vd.Transporter", matchIds] },
            },
          },
        },
      },
      { $unwind: "$VoucharData" },
      {
        $group: single
          ? {
              _id: null,
              Debit: { $sum: toAmountExpr("$VoucharData.Debit") },
              Credit: { $sum: toAmountExpr("$VoucharData.Credit") },
            }
          : {
              _id: { $toString: "$VoucharData.Transporter" },
              Debit: { $sum: toAmountExpr("$VoucharData.Debit") },
              Credit: { $sum: toAmountExpr("$VoucharData.Credit") },
            },
      },
    ];

    const rows = await agg(Voucher, pipeline);
    if (single) {
      return rows[0] || { Debit: 0, Credit: 0 };
    }
    return rows;
  }

  /** Period voucher lines for one transporter (detail ledger). */
  async findPeriodLines({ startDate, endDate, transporterId }) {
    if (!startDate || !endDate || startDate > endDate) return [];
    const ids = toMatchIds([transporterId]);
    if (!ids.length) return [];

    const pipeline = [
      {
        $match: {
          ...voucherDateRange(startDate, endDate),
          ...postedVoucherMatch(),
          "VoucharData.Transporter": { $in: ids },
        },
      },
      {
        $addFields: {
          VoucharData: {
            $filter: {
              input: "$VoucharData",
              as: "vd",
              cond: { $in: ["$$vd.Transporter", ids] },
            },
          },
        },
      },
      { $unwind: { path: "$VoucharData", includeArrayIndex: "lineIndex" } },
      {
        $project: {
          voucherId: { $toString: "$_id" },
          voucherNo: { $ifNull: ["$VoucherNumber", ""] },
          voucherType: { $ifNull: ["$VoucherType", ""] },
          date: "$VoucherDate",
          Debit: toAmountExpr("$VoucharData.Debit"),
          Credit: toAmountExpr("$VoucharData.Credit"),
          Narration: { $ifNull: ["$VoucharData.Narration", ""] },
          Account: { $ifNull: ["$VoucharData.Account", ""] },
          Ref: {
            $ifNull: [
              "$VoucharData.TransporterRef2",
              {
                $ifNull: [
                  "$VoucharData.Ref",
                  { $ifNull: ["$VoucharData.ClientRef2", ""] },
                ],
              },
            ],
          },
          Cheque: {
            $ifNull: [
              "$VoucharData.ChequeNo",
              {
                $ifNull: [
                  "$ChequeNumber",
                  { $ifNull: ["$Cheque", ""] },
                ],
              },
            ],
          },
          ChequeDate: {
            $ifNull: [
              "$VoucharData.ChequeDate",
              { $ifNull: ["$ChequeDate", ""] },
            ],
          },
          lineIndex: 1,
        },
      },
      { $sort: { date: 1, voucherNo: 1, lineIndex: 1 } },
    ];

    return agg(Voucher, pipeline);
  }

  async findDistributorInvoicesByCodes(codes = []) {
    const list = [
      ...new Set(codes.map((c) => String(c || "").trim()).filter(Boolean)),
    ];
    if (!list.length) return [];
    return DistrbutorInvoice.find({
      DitributorInvoiceCode: mongoose.trusted({ $in: list }),
    })
      .select({ DitributorInvoiceCode: 1, DcNumber: 1, InvoiceDate: 1 })
      .lean();
  }

  async findDcsByCodes(codes = []) {
    const list = [
      ...new Set(codes.map((c) => String(c || "").trim()).filter(Boolean)),
    ];
    if (!list.length) return [];
    return OrderDc.find({
      DCCode: mongoose.trusted({ $in: list }),
    })
      .select({ DCCode: 1, BiltyNumber: 1, DCDate: 1 })
      .lean();
  }
}

export const transporterLedgerRepository = new TransporterLedgerRepository();
