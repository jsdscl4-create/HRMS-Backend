import {
  voucherInvoiceRefEmptyValues,
  voucherInvoiceRefTypes,
} from "../../../../constants/VoucherInvoiceRef.constants.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import Voucher from "../../../../model/voucher.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const text = (value) => String(value ?? "").trim();

/** Missing / junk numbers become 0 so a bad cell cannot poison the credit total. */
const num = (field) => voucherAmountExpr(field);

/**
 * Most voucher dates are "YYYY-MM-DD" strings; a few are Date objects.
 * Normalise both so string compare and sort stay correct.
 */
const dateKey = {
  $cond: [
    { $eq: [{ $type: "$VoucherDate" }, "date"] },
    { $dateToString: { format: "%Y-%m-%d", date: "$VoucherDate" } },
    { $substrBytes: [{ $toString: "$VoucherDate" }, 0, 10] },
  ],
};

const trimString = (field) => ({
  $trim: { input: { $toString: { $ifNull: [field, ""] } } },
});

export class VoucherInvoiceRefRepository {
  /**
   * Line pipeline: CR/BR/JV in the date range → one doc per line → client +
   * filled-ref rules → optional store quirk → projected row shape.
   */
  linePipeline({ startDate, endDate, storeIds, search }) {
    const start = new Date(`${startDate}T00:00:00.000Z`);
    const end = new Date(`${endDate}T23:59:59.999Z`);

    // Index on (VoucherType, VoucherDate) covers both the string and Date forms.
    const headerMatch = {
      VoucherType: { $in: voucherInvoiceRefTypes },
      $or: [
        { VoucherDate: { $gte: startDate, $lte: endDate } },
        { VoucherDate: { $gte: start, $lte: end } },
      ],
    };

    const stages = [
      { $match: headerMatch },
      {
        $project: {
          VoucherNumber: 1,
          VoucherDate: 1,
          VoucherType: 1,
          status: 1,
          Type: 1,
          ChequeNumber: 1,
          VoucharData: 1,
        },
      },
      { $unwind: "$VoucharData" },
      {
        $addFields: {
          clientId: trimString("$VoucharData.Client"),
          clientRef2: trimString("$VoucharData.ClientRef2"),
          ref: trimString("$VoucharData.Ref"),
          // Same as legacy `line.store || line.Store`:
          // number 0 / "" / null / false fall through; the string "0" stays "0"
          // (truthy in JS), so a store filter drops those lines.
          lineStore: {
            $let: {
              vars: {
                picked: {
                  $cond: [
                    {
                      $and: [
                        { $ne: [{ $ifNull: ["$VoucharData.store", null] }, null] },
                        { $ne: ["$VoucharData.store", ""] },
                        { $ne: ["$VoucharData.store", 0] },
                        { $ne: ["$VoucharData.store", false] },
                      ],
                    },
                    "$VoucharData.store",
                    {
                      $cond: [
                        {
                          $and: [
                            { $ne: [{ $ifNull: ["$VoucharData.Store", null] }, null] },
                            { $ne: ["$VoucharData.Store", ""] },
                            { $ne: ["$VoucharData.Store", 0] },
                            { $ne: ["$VoucharData.Store", false] },
                          ],
                        },
                        "$VoucharData.Store",
                        "",
                      ],
                    },
                  ],
                },
              },
              in: {
                $trim: {
                  input: { $toString: { $ifNull: ["$$picked", ""] } },
                },
              },
            },
          },
          date: dateKey,
        },
      },
      {
        $match: {
          clientId: { $ne: "" },
          $or: [
            { clientRef2: { $nin: voucherInvoiceRefEmptyValues } },
            { ref: { $nin: voucherInvoiceRefEmptyValues } },
          ],
        },
      },
    ];

    // Blank lineStore stays even when a store filter is active (legacy quirk).
    if (storeIds.length) {
      stages.push({
        $match: {
          $or: [
            { lineStore: "" },
            { lineStore: { $in: storeIds.map(text) } },
          ],
        },
      });
    }

    stages.push({
      $project: {
        _id: 0,
        voucherNumber: "$VoucherNumber",
        date: 1,
        voucherType: "$VoucherType",
        // status is sometimes bool, sometimes "Post"/"Unpost" — always a string for search/UI.
        status: { $toString: { $ifNull: ["$status", ""] } },
        type: { $toString: { $ifNull: ["$Type", ""] } },
        clientId: 1,
        clientRef2: 1,
        ref: 1,
        credit: num("$VoucharData.Credit"),
        debit: num("$VoucharData.Debit"),
        chq: {
          $ifNull: [
            "$VoucharData.Chq",
            { $ifNull: ["$ChequeNumber", ""] },
          ],
        },
        narration: { $ifNull: ["$VoucharData.Narration", ""] },
        store: "$lineStore",
      },
    });

    // Search runs on the projected shape so field names match the row.
    if (search?.pattern) {
      const or = [
        { voucherNumber: { $regex: search.pattern, $options: "i" } },
        { date: { $regex: search.pattern, $options: "i" } },
        { voucherType: { $regex: search.pattern, $options: "i" } },
        { status: { $regex: search.pattern, $options: "i" } },
        { type: { $regex: search.pattern, $options: "i" } },
        { clientRef2: { $regex: search.pattern, $options: "i" } },
        { ref: { $regex: search.pattern, $options: "i" } },
        { chq: { $regex: search.pattern, $options: "i" } },
        { narration: { $regex: search.pattern, $options: "i" } },
        { store: { $regex: search.pattern, $options: "i" } },
      ];
      if (search.clientIds?.length) {
        or.push({ clientId: { $in: search.clientIds } });
      }
      stages.push({ $match: { $or: or } });
    }

    return stages;
  }

  aggregate(pipeline) {
    return Voucher.collection.aggregate(pipeline, { allowDiskUse: true });
  }

  /**
   * One page of lines plus count and credit/debit totals over the full set.
   * Sort of voucher fields happens in Mongo; client name/code sort is done in the service.
   */
  async queryPage(spec, { skip, limit, withTotals, sort }) {
    const lines = this.linePipeline(spec);
    const sortStage = { $sort: this.mongoSort(sort) };
    const page = [{ $skip: skip }, { $limit: limit }];

    if (!withTotals) {
      const rows = await this.aggregate([...lines, sortStage, ...page]).toArray();
      return { rows, total: null, totals: null };
    }

    const [facet] = await this.aggregate([
      ...lines,
      sortStage,
      {
        $facet: {
          rows: page,
          total: [{ $count: "n" }],
          totals: [
            {
              $group: {
                _id: null,
                credit: { $sum: "$credit" },
                debit: { $sum: "$debit" },
              },
            },
          ],
        },
      },
    ]).toArray();

    return {
      rows: facet?.rows || [],
      total: facet?.total?.[0]?.n || 0,
      totals: facet?.totals?.[0] || { credit: 0, debit: 0 },
    };
  }

  /** Every matching line, in the requested voucher-field order. */
  cursor(spec, sort, batchSize) {
    return this.aggregate([
      ...this.linePipeline(spec),
      { $sort: this.mongoSort(sort) },
    ]).batchSize(batchSize);
  }

  /** Fields Mongo can sort without a client join. */
  mongoSort({ sortBy, sortDir }) {
    const dir = sortDir === "desc" ? -1 : 1;
    const clientFields = new Set(["clientName", "clientCode"]);
    if (clientFields.has(sortBy)) {
      return { date: 1, voucherNumber: 1 };
    }
    if (sortBy === "date") return { date: dir, voucherNumber: 1 };
    if (sortBy === "voucherNumber") return { voucherNumber: dir, date: 1 };
    return { [sortBy]: dir, date: 1, voucherNumber: 1 };
  }

  needsClientSort(sortBy) {
    return sortBy === "clientName" || sortBy === "clientCode";
  }

  /** All matching lines — used when sorting by client name/code. */
  async findAll(spec, sort) {
    return this.aggregate([
      ...this.linePipeline(spec),
      { $sort: this.mongoSort(sort) },
    ]).toArray();
  }

  /**
   * Customer wins when the same id somehow exists in both collections.
   * name/code fields match the legacy mapping exactly.
   */
  async loadClients(ids) {
    const values = oidList(ids);
    if (!values.length) return new Map();

    const [customers, distributors] = await Promise.all([
      Customer.collection
        .find(
          { _id: { $in: values } },
          { projection: { CutomerName: 1, SalesFlowRef: 1, code: 1 } },
        )
        .toArray(),
      Distributor.collection
        .find(
          { _id: { $in: values } },
          {
            projection: {
              DistrbutorName: 1,
              OldCode: 1,
              DistrbutorSystemCode: 1,
            },
          },
        )
        .toArray(),
    ]);

    const clients = new Map();
    for (const doc of distributors) {
      clients.set(text(doc._id), {
        name: text(doc.DistrbutorName),
        code: text(doc.OldCode) || text(doc.DistrbutorSystemCode),
      });
    }
    for (const doc of customers) {
      clients.set(text(doc._id), {
        name: text(doc.CutomerName),
        code: text(doc.SalesFlowRef) || text(doc.code),
      });
    }
    return clients;
  }

  /** Client ids whose name or code contains the search text (for the search $in). */
  async findClientIdsBySearch(search) {
    const needle = text(search);
    if (!needle) return [];
    const pattern = { $regex: needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    const [customers, distributors] = await Promise.all([
      Customer.collection
        .find(
          {
            $or: [
              { CutomerName: pattern },
              { SalesFlowRef: pattern },
              { code: pattern },
            ],
          },
          { projection: { _id: 1 } },
        )
        .toArray(),
      Distributor.collection
        .find(
          {
            $or: [
              { DistrbutorName: pattern },
              { OldCode: pattern },
              { DistrbutorSystemCode: pattern },
            ],
          },
          { projection: { _id: 1 } },
        )
        .toArray(),
    ]);
    return [...customers, ...distributors].map((doc) => text(doc._id));
  }
}
