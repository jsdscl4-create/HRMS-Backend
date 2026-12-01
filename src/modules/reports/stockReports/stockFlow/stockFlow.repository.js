import mongoose from "mongoose";
import { OrderDc } from "../../../distributor/deliveryChallan/deliveryChallan.model.js";
import { OpeningInventory } from "../../../setups/openings/openingInventory/openingInventory.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { PurchaseInvoice } from "../../../transactions/purchaseInovice/purchaseInvoice.model.js";
import { PurchaseReturn } from "../../../transactions/purchaseReturn/purchaseReturn.model.js";
import { Rc } from "../../../transactions/rc/rc.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../../../transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import { StockAdjustment } from "../../../transactions/stockAdjustment/stockAdjustment.model.js";
import { StockReplacement } from "../../../transactions/stockReplacement/stockReplacement.model.js";
import { InventoryTransferIn } from "../../../transactions/transferIn/transferIn.model.js";
import { InventoryTransferOut } from "../../../transactions/transferOut/transferOut.model.js";
import { objectIdIn, toObjectId } from "../../../../utils/objectId.js";

const AGG_OPTS = { allowDiskUse: true };

const toDouble = (path) => ({
  $convert: { input: path, to: "double", onError: 0, onNull: 0 },
});

const ymd = (path) => ({
  $substrCP: [
    {
      $cond: [
        { $eq: [{ $type: path }, "date"] },
        { $dateToString: { format: "%Y-%m-%d", date: path } },
        { $toString: path },
      ],
    },
    0,
    10,
  ],
});

const bucketSum = (datePath, boxExpr, from, to) => {
  if (!from || !to || from > to) return { $sum: 0 };
  return {
    $sum: {
      $cond: [
        {
          $and: [{ $gte: [datePath, from] }, { $lte: [datePath, to] }],
        },
        boxExpr,
        0,
      ],
    },
  };
};

/** Purchase Store may be ObjectId or String — match both. */
const idVariants = (ids = []) =>
  (Array.isArray(ids) ? ids : []).flatMap((id) => {
    const text = String(id || "").trim();
    if (!text) return [];
    const oid = toObjectId(text);
    return oid ? [text, oid] : [text];
  });

const storeMatch = (storeIds, field = "Store") => {
  const ids = idVariants(storeIds);
  return ids.length ? { [field]: { $in: ids } } : {};
};

const storeIdExpr = {
  $toString: { $ifNull: ["$Store", ""] },
};

const productIdExpr = (productPath) => ({
  $let: {
    vars: { p: productPath },
    in: {
      $toString: {
        $cond: [
          { $eq: [{ $type: "$$p" }, "object"] },
          { $ifNull: ["$$p.value", { $ifNull: ["$$p._id", "$$p"] }] },
          "$$p",
        ],
      },
    },
  },
});

const lineBoxExpr = (totalBoxPath, boxPath) => ({
  $let: {
    vars: {
      tb: toDouble(totalBoxPath),
      b: toDouble(boxPath),
    },
    in: {
      $cond: [{ $gt: [{ $abs: "$$tb" }, 0] }, "$$tb", "$$b"],
    },
  },
});

/**
 * RC lines: new schema is ctn/box; old is carton/totalBox.
 * totalBoxes = (ctn × BoxinCarton) + box; if that is 0, fall back to totalBox.
 */
const rcLineBoxesExpr = {
  $let: {
    vars: {
      bic: toDouble({
        $ifNull: [{ $arrayElemAt: ["$_prod.BoxinCarton", 0] }, 0],
      }),
      ctn: toDouble({
        $ifNull: ["$RcData.ctn", { $ifNull: ["$RcData.carton", 0] }],
      }),
      box: toDouble({ $ifNull: ["$RcData.box", 0] }),
      tb: toDouble({ $ifNull: ["$RcData.totalBox", 0] }),
    },
    in: {
      $let: {
        vars: {
          computed: {
            $add: [
              {
                $multiply: [
                  "$$ctn",
                  { $cond: [{ $gt: ["$$bic", 0] }, "$$bic", 0] },
                ],
              },
              "$$box",
            ],
          },
        },
        in: {
          $cond: [
            { $gt: [{ $abs: "$$computed" }, 0] },
            "$$computed",
            "$$tb",
          ],
        },
      },
    },
  },
};

const rcProductExpr = {
  $ifNull: ["$RcData.product", "$RcData.productId"],
};
const purchaseBoxExpr = lineBoxExpr(
  "$PurchaseData.totalBox",
  "$PurchaseData.box",
);
/**
 * Sales invoice lines: prefer totalBox (canonical saved qty).
 * Else (carton|ctn × BoxinCarton) + box — covers rows that only kept carton/box.
 */
const salesInvoiceBoxExpr = {
  $let: {
    vars: {
      bic: toDouble({
        $ifNull: [{ $arrayElemAt: ["$_prod.BoxinCarton", 0] }, 0],
      }),
      ctn: toDouble({
        $ifNull: [
          "$SalesData.carton",
          { $ifNull: ["$SalesData.ctn", 0] },
        ],
      }),
      box: toDouble({ $ifNull: ["$SalesData.box", 0] }),
      tb: toDouble({ $ifNull: ["$SalesData.totalBox", 0] }),
    },
    in: {
      $let: {
        vars: {
          computed: {
            $add: [
              {
                $multiply: [
                  "$$ctn",
                  { $cond: [{ $gt: ["$$bic", 0] }, "$$bic", 0] },
                ],
              },
              "$$box",
            ],
          },
        },
        in: {
          $cond: [
            { $gt: [{ $abs: "$$tb" }, 0] },
            "$$tb",
            "$$computed",
          ],
        },
      },
    },
  },
};
const salesReturnBoxExpr = lineBoxExpr(
  "$_returnLines.totalBox",
  "$_returnLines.box",
);
const purchaseReturnBoxExpr = lineBoxExpr(
  "$PurchaseReturnData.totalBox",
  "$PurchaseReturnData.box",
);
const transferOutBoxExpr = lineBoxExpr(
  "$TransferData.totalBox",
  "$TransferData.box",
);
const transferInBoxExpr = lineBoxExpr(
  "$TransferData.totalBox",
  "$TransferData.box",
);
const replacementFromBoxExpr = lineBoxExpr(
  "$ReplacementData.totalBoxesFrom",
  "$ReplacementData.boxFrom",
);
const replacementToBoxExpr = lineBoxExpr(
  "$ReplacementData.totalBoxesTo",
  "$ReplacementData.boxTo",
);

/** Match docs that touch any selected store on From or To. */
const transferStoreTouchMatch = (storeIds) => {
  const ids = idVariants(storeIds);
  if (!ids.length) return {};
  return {
    $or: [{ StoreFrom: { $in: ids } }, { StoreTo: { $in: ids } }],
  };
};

const storeIdInFilter = (storeIds, fieldPath) => {
  const ids = (Array.isArray(storeIds) ? storeIds : [])
    .map((id) => String(id || "").trim())
    .filter(Boolean);
  if (!ids.length) return {};
  return { [fieldPath]: { $in: ids } };
};

/** Merge parallel store×product bucket rows (throughStart + period). */
const mergeQtyBuckets = (...lists) => {
  const map = new Map();
  for (const list of lists) {
    for (const row of list || []) {
      const sid = String(row?._id?.storeId || "");
      const pid = String(row?._id?.productId || "");
      if (!sid || !pid) continue;
      const key = `${sid}::${pid}`;
      const cur = map.get(key) || {
        _id: { storeId: sid, productId: pid },
        throughStart: 0,
        period: 0,
      };
      cur.throughStart += Number(row.throughStart) || 0;
      cur.period += Number(row.period) || 0;
      map.set(key, cur);
    }
  }
  return [...map.values()];
};

const transferGroupStages = (boxField, throughStartFrom, throughStartTo, periodFrom, periodTo) => [
  { $unwind: "$TransferData" },
  {
    $addFields: {
      _productId: productIdExpr("$TransferData.product"),
      _xferBox: boxField,
    },
  },
  { $match: productIdOk },
  {
    $group: {
      _id: { storeId: "$_storeId", productId: "$_productId" },
      throughStart: bucketSum(
        "$_xferDate",
        "$_xferBox",
        throughStartFrom,
        throughStartTo,
      ),
      period: bucketSum("$_xferDate", "$_xferBox", periodFrom, periodTo),
    },
  },
];

const productIdOk = {
  _productId: { $nin: [null, "", "null", "undefined"] },
};

export const StockFlowRepository = {
  /** Opening book that covers the report start date (same as New Stock Flow). */
  findOpeningForStart: async (startDate) => {
    const day = String(startDate || "").slice(0, 10);
    // DateStart/DateEnd are strings — operators need mongoose.trusted (Mongoose 9).
    const docs = await OpeningInventory.find({
      DateStart: mongoose.trusted({ $lte: day }),
      DateEnd: mongoose.trusted({ $gte: day }),
    })
      .select("DateStart DateEnd InvoetoryData")
      .sort({ DateStart: -1 })
      .lean();
    return docs[0] || null;
  },

  /** @deprecated Prefer findOpeningForStart — kept for callers still on FY key. */
  findOpeningForFy: async (fyStart) =>
    StockFlowRepository.findOpeningForStart(fyStart),

  findProducts: () =>
    Sku.find({})
      .select(
        "ProductName BoxinCarton PcsinBox TPSale RetailPrice salesFlowRef code mastercode",
      )
      .lean(),

  findStoresByIds: async (storeIds = []) => {
    const filter = objectIdIn(storeIds);
    // No valid ids in a non-empty list → empty result (avoid CastError).
    if (!filter) {
      if (storeIds.length) return [];
      return Store.find({}).select("StoreName code").lean();
    }
    return Store.find({ _id: filter }).select("StoreName code").lean();
  },

  /**
   * Parallel movement buckets grouped by { storeId, productId }.
   * throughStart = preFrom → day before startDate (opening roll-forward).
   * period = startDate → endDate (display columns + closing period moves).
   */
  loadBuckets: async ({
    storeIds,
    preFrom,
    rangeEnd,
    throughStartFrom,
    throughStartTo,
    periodFrom,
    periodTo,
    damage,
    /** RC opening window start (cutover 2026-09-15). */
    rcOpenFrom,
    /** Purchase opening window end (day before RC cutover). */
    purchaseOpenTo,
  }) => {
    const wantFresh = damage === "Fresh";
    const wantDamageOnly = damage === "Damage";

    const rcThroughFrom = rcOpenFrom || throughStartFrom;
    const purchaseThroughTo = purchaseOpenTo || null;

    const rcPostedMatch = { PostStatus: { $ne: "false" } };
    // Legacy typo "Deliverd" + current enum "Delivered"
    const dcDeliveredMatch = {
      PostStatus: { $in: ["Invoiced", "Deliverd", "Delivered"] },
    };
    const returnPostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };
    // Purchase — no PostStatus filter (same as New Stock Flow / Inventory Valuation)
    const salesPostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };
    const adjPostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };
    const transferOutPostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };
    // Transfer In: boolean posted + legacy "Received"
    const transferInPostedMatch = {
      PostStatus: {
        $in: [true, "true", "True", "Received", "received"],
      },
    };
    const replacementPostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };

    const salesReturnCondition =
      wantFresh
        ? { Condition: { $ne: "Damage" } }
        : wantDamageOnly
          ? { Condition: "Damage" }
          : {};

    const agg = (Model, pipeline) =>
      Model.collection.aggregate(pipeline, AGG_OPTS).toArray();

    const [
      rc,
      purchase,
      sales,
      dc,
      salesReturn,
      purchaseReturn,
      adjustment,
      transferOutFromTout,
      transferInFromTout,
      transferInFromTin,
      transferOutFromTin,
      replacementFresh,
      replacementDamage,
    ] = await Promise.all([
      agg(Rc, [
        { $match: { ...rcPostedMatch, ...storeMatch(storeIds) } },
        { $addFields: { _rcDate: ymd("$RcDate"), _storeId: storeIdExpr } },
        {
          $match: {
            _rcDate: { $gte: preFrom, $lte: rangeEnd },
            _storeId: { $ne: "" },
          },
        },
        { $unwind: "$RcData" },
        {
          $addFields: {
            _productId: productIdExpr(rcProductExpr),
          },
        },
        { $match: productIdOk },
        {
          $lookup: {
            from: "products",
            let: {
              pid: {
                $convert: {
                  input: "$_productId",
                  to: "objectId",
                  onError: null,
                  onNull: null,
                },
              },
            },
            pipeline: [
              { $match: { $expr: { $eq: ["$_id", "$$pid"] } } },
              { $project: { BoxinCarton: 1 } },
              { $limit: 1 },
            ],
            as: "_prod",
          },
        },
        {
          $addFields: {
            _rcBox: rcLineBoxesExpr,
          },
        },
        {
          $group: {
            _id: { storeId: "$_storeId", productId: "$_productId" },
            // Opening stock-in via RC only from cutover (2026-09-15) onward
            throughStart: bucketSum(
              "$_rcDate",
              "$_rcBox",
              rcThroughFrom,
              throughStartTo,
            ),
            period: bucketSum("$_rcDate", "$_rcBox", periodFrom, periodTo),
          },
        },
      ]),

      // Purchase — opening stock-in before RC cutover + period display column
      agg(PurchaseInvoice, [
        {
          $match: {
            ...storeMatch(storeIds),
            PurchaseInvoiceDate: {
              $gte: String(preFrom),
              $lte: `${periodTo}\uffff`,
            },
          },
        },
        {
          $addFields: {
            _piDate: ymd("$PurchaseInvoiceDate"),
            _storeId: storeIdExpr,
          },
        },
        {
          $match: {
            _piDate: { $gte: preFrom, $lte: periodTo },
            _storeId: { $ne: "" },
          },
        },
        { $unwind: "$PurchaseData" },
        {
          $addFields: {
            _productId: productIdExpr("$PurchaseData.product"),
            _piBox: purchaseBoxExpr,
          },
        },
        { $match: productIdOk },
        {
          $group: {
            _id: { storeId: "$_storeId", productId: "$_productId" },
            throughStart: bucketSum(
              "$_piDate",
              "$_piBox",
              throughStartFrom,
              purchaseThroughTo,
            ),
            period: bucketSum("$_piDate", "$_piBox", periodFrom, periodTo),
          },
        },
      ]),

      // Sales Invoice — company stores sell by invoice (skip for Damage-only view)
      wantDamageOnly
        ? Promise.resolve([])
        : agg(SalesInvoice, [
            {
              $match: {
                ...salesPostedMatch,
                ...storeMatch(storeIds),
              },
            },
            {
              $addFields: {
                _siDate: ymd("$SalesInvoiceDate"),
                _storeId: storeIdExpr,
              },
            },
            {
              $match: {
                _siDate: { $gte: preFrom, $lte: rangeEnd },
                _storeId: { $ne: "" },
              },
            },
            { $unwind: "$SalesData" },
            {
              $addFields: {
                _productId: productIdExpr("$SalesData.product"),
              },
            },
            { $match: productIdOk },
            {
              $lookup: {
                from: "products",
                let: {
                  pid: {
                    $convert: {
                      input: "$_productId",
                      to: "objectId",
                      onError: null,
                      onNull: null,
                    },
                  },
                },
                pipeline: [
                  { $match: { $expr: { $eq: ["$_id", "$$pid"] } } },
                  { $project: { BoxinCarton: 1 } },
                  { $limit: 1 },
                ],
                as: "_prod",
              },
            },
            {
              $addFields: {
                _siBox: salesInvoiceBoxExpr,
              },
            },
            {
              $group: {
                _id: { storeId: "$_storeId", productId: "$_productId" },
                throughStart: bucketSum(
                  "$_siDate",
                  "$_siBox",
                  throughStartFrom,
                  throughStartTo,
                ),
                period: bucketSum("$_siDate", "$_siBox", periodFrom, periodTo),
              },
            },
          ]),

      agg(OrderDc, [
        { $match: { ...dcDeliveredMatch, ...storeMatch(storeIds) } },
        { $addFields: { _dcDate: ymd("$DCDate"), _storeId: storeIdExpr } },
        {
          $match: {
            _dcDate: { $gte: preFrom, $lte: rangeEnd },
            _storeId: { $ne: "" },
          },
        },
        { $unwind: "$DCData" },
        {
          $addFields: {
            _productId: productIdExpr("$DCData.product"),
            _dcBox: toDouble("$DCData.DeliveredBox"),
          },
        },
        {
          $match: {
            ...productIdOk,
            _dcBox: { $gt: 0 },
          },
        },
        {
          $group: {
            _id: { storeId: "$_storeId", productId: "$_productId" },
            throughStart: bucketSum(
              "$_dcDate",
              "$_dcBox",
              throughStartFrom,
              throughStartTo,
            ),
            period: bucketSum("$_dcDate", "$_dcBox", periodFrom, periodTo),
          },
        },
      ]),

      // Sales Return — SalesData if present, else SalesReturnData
      agg(SalesInvoiceReturn, [
        {
          $match: {
            $and: [
              storeMatch(storeIds),
              returnPostedMatch,
              salesReturnCondition,
            ].filter((part) => Object.keys(part).length),
          },
        },
        {
          $addFields: {
            _srd: ymd("$SalesInvoiceReturnDate"),
            _storeId: storeIdExpr,
            _returnLines: {
              $cond: [
                { $gt: [{ $size: { $ifNull: ["$SalesData", []] } }, 0] },
                "$SalesData",
                { $ifNull: ["$SalesReturnData", []] },
              ],
            },
          },
        },
        {
          $match: {
            _srd: { $gte: preFrom, $lte: rangeEnd },
            _storeId: { $ne: "" },
          },
        },
        { $unwind: "$_returnLines" },
        {
          $addFields: {
            _productId: productIdExpr("$_returnLines.product"),
            _sretBox: salesReturnBoxExpr,
          },
        },
        { $match: productIdOk },
        {
          $group: {
            _id: { storeId: "$_storeId", productId: "$_productId" },
            throughStart: bucketSum(
              "$_srd",
              "$_sretBox",
              throughStartFrom,
              throughStartTo,
            ),
            period: bucketSum("$_srd", "$_sretBox", periodFrom, periodTo),
          },
        },
      ]),

      agg(PurchaseReturn, [
        {
          $match: {
            $and: [storeMatch(storeIds), returnPostedMatch].filter(
              (part) => Object.keys(part).length,
            ),
          },
        },
        {
          $addFields: {
            _prd: ymd("$PurchaseReturnDate"),
            _storeId: storeIdExpr,
          },
        },
        {
          $match: {
            _prd: { $gte: preFrom, $lte: rangeEnd },
            _storeId: { $ne: "" },
          },
        },
        { $unwind: "$PurchaseReturnData" },
        { $match: { "PurchaseReturnData.Condition": "Fresh" } },
        {
          $addFields: {
            _productId: productIdExpr("$PurchaseReturnData.product"),
            _pretBox: purchaseReturnBoxExpr,
          },
        },
        { $match: productIdOk },
        {
          $group: {
            _id: { storeId: "$_storeId", productId: "$_productId" },
            throughStart: bucketSum(
              "$_prd",
              "$_pretBox",
              throughStartFrom,
              throughStartTo,
            ),
            period: bucketSum("$_prd", "$_pretBox", periodFrom, periodTo),
          },
        },
      ]),

      agg(StockAdjustment, [
        {
          $match: {
            $and: [adjPostedMatch, storeMatch(storeIds)].filter(
              (part) => Object.keys(part).length,
            ),
          },
        },
        {
          $addFields: {
            _adjDate: ymd("$AdjustmentDate"),
            _storeId: storeIdExpr,
          },
        },
        {
          $match: {
            _adjDate: { $gte: preFrom, $lte: rangeEnd },
            _storeId: { $ne: "" },
          },
        },
        { $unwind: "$AdjustmentData" },
        {
          $addFields: {
            _productId: productIdExpr({
              $ifNull: [
                "$AdjustmentData.product",
                {
                  $ifNull: [
                    "$AdjustmentData.productName",
                    "$AdjustmentData.Product",
                  ],
                },
              ],
            }),
          },
        },
        { $match: productIdOk },
        {
          $group: {
            _id: { storeId: "$_storeId", productId: "$_productId" },
            throughStartLess: bucketSum(
              "$_adjDate",
              toDouble("$AdjustmentData.lessBox"),
              throughStartFrom,
              throughStartTo,
            ),
            throughStartAdd: bucketSum(
              "$_adjDate",
              toDouble("$AdjustmentData.addBox"),
              throughStartFrom,
              throughStartTo,
            ),
            periodLess: bucketSum(
              "$_adjDate",
              toDouble("$AdjustmentData.lessBox"),
              periodFrom,
              periodTo,
            ),
            periodAdd: bucketSum(
              "$_adjDate",
              toDouble("$AdjustmentData.addBox"),
              periodFrom,
              periodTo,
            ),
          },
        },
      ]),

      // Transfer Out doc → stock OUT (Internal: StoreFrom, External: StoreTo)
      agg(InventoryTransferOut, [
        {
          $match: {
            $and: [
              transferOutPostedMatch,
              transferStoreTouchMatch(storeIds),
            ].filter((part) => Object.keys(part).length),
          },
        },
        {
          $addFields: {
            _xferDate: ymd("$TransferOutDate"),
            _storeId: {
              $cond: [
                { $eq: ["$TransferType", "Internal Transfer"] },
                { $toString: { $ifNull: ["$StoreFrom", ""] } },
                { $toString: { $ifNull: ["$StoreTo", ""] } },
              ],
            },
          },
        },
        {
          $match: {
            $and: [
              { _xferDate: { $gte: preFrom, $lte: rangeEnd } },
              { _storeId: { $ne: "" } },
              storeIdInFilter(storeIds, "_storeId"),
            ].filter((part) => Object.keys(part).length),
          },
        },
        ...transferGroupStages(
          transferOutBoxExpr,
          throughStartFrom,
          throughStartTo,
          periodFrom,
          periodTo,
        ),
      ]),

      // Transfer Out doc → stock IN at StoreTo (Internal only)
      agg(InventoryTransferOut, [
        {
          $match: {
            $and: [
              transferOutPostedMatch,
              { TransferType: "Internal Transfer" },
              transferStoreTouchMatch(storeIds),
            ].filter((part) => Object.keys(part).length),
          },
        },
        {
          $addFields: {
            _xferDate: ymd("$TransferOutDate"),
            _storeId: { $toString: { $ifNull: ["$StoreTo", ""] } },
          },
        },
        {
          $match: {
            $and: [
              { _xferDate: { $gte: preFrom, $lte: rangeEnd } },
              { _storeId: { $ne: "" } },
              storeIdInFilter(storeIds, "_storeId"),
            ].filter((part) => Object.keys(part).length),
          },
        },
        ...transferGroupStages(
          transferOutBoxExpr,
          throughStartFrom,
          throughStartTo,
          periodFrom,
          periodTo,
        ),
      ]),

      // Transfer In doc → stock IN at StoreTo (posted or legacy Received)
      agg(InventoryTransferIn, [
        {
          $match: {
            $and: [
              transferInPostedMatch,
              transferStoreTouchMatch(storeIds),
            ].filter((part) => Object.keys(part).length),
          },
        },
        {
          $addFields: {
            _xferDate: ymd("$TransferInDate"),
            _storeId: { $toString: { $ifNull: ["$StoreTo", ""] } },
          },
        },
        {
          $match: {
            $and: [
              { _xferDate: { $gte: preFrom, $lte: rangeEnd } },
              { _storeId: { $ne: "" } },
              storeIdInFilter(storeIds, "_storeId"),
            ].filter((part) => Object.keys(part).length),
          },
        },
        ...transferGroupStages(
          transferInBoxExpr,
          throughStartFrom,
          throughStartTo,
          periodFrom,
          periodTo,
        ),
      ]),

      // Transfer In doc → stock OUT at StoreFrom (Internal / legacy with From)
      agg(InventoryTransferIn, [
        {
          $match: {
            $and: [
              transferInPostedMatch,
              transferStoreTouchMatch(storeIds),
              {
                StoreFrom: {
                  $nin: [null, "", "null", "undefined"],
                },
              },
            ].filter((part) => Object.keys(part).length),
          },
        },
        {
          $addFields: {
            _xferDate: ymd("$TransferInDate"),
            _storeId: { $toString: { $ifNull: ["$StoreFrom", ""] } },
          },
        },
        {
          $match: {
            $and: [
              { _xferDate: { $gte: preFrom, $lte: rangeEnd } },
              { _storeId: { $ne: "" } },
              storeIdInFilter(storeIds, "_storeId"),
            ].filter((part) => Object.keys(part).length),
          },
        },
        ...transferGroupStages(
          transferInBoxExpr,
          throughStartFrom,
          throughStartTo,
          periodFrom,
          periodTo,
        ),
      ]),

      // Stock Replacement — matches stockReplacement.service stock moves:
      // Fresh TotalProduct: minus productTo (good stock given out)
      // Damage stock: plus productFrom (damaged stock taken in)
      wantDamageOnly
        ? Promise.resolve([])
        : agg(StockReplacement, [
            {
              $match: {
                $and: [replacementPostedMatch, storeMatch(storeIds)].filter(
                  (part) => Object.keys(part).length,
                ),
              },
            },
            {
              $addFields: {
                _replDate: ymd("$ReplacementDate"),
                _storeId: storeIdExpr,
              },
            },
            {
              $match: {
                _replDate: { $gte: preFrom, $lte: rangeEnd },
                _storeId: { $ne: "" },
              },
            },
            { $unwind: "$ReplacementData" },
            {
              $addFields: {
                _productId: productIdExpr("$ReplacementData.productTo"),
                _replBox: replacementToBoxExpr,
              },
            },
            { $match: productIdOk },
            {
              $group: {
                _id: { storeId: "$_storeId", productId: "$_productId" },
                throughStart: bucketSum(
                  "$_replDate",
                  "$_replBox",
                  throughStartFrom,
                  throughStartTo,
                ),
                period: bucketSum(
                  "$_replDate",
                  "$_replBox",
                  periodFrom,
                  periodTo,
                ),
              },
            },
          ]),
      wantFresh
        ? Promise.resolve([])
        : agg(StockReplacement, [
            {
              $match: {
                $and: [replacementPostedMatch, storeMatch(storeIds)].filter(
                  (part) => Object.keys(part).length,
                ),
              },
            },
            {
              $addFields: {
                _replDate: ymd("$ReplacementDate"),
                _storeId: storeIdExpr,
              },
            },
            {
              $match: {
                _replDate: { $gte: preFrom, $lte: rangeEnd },
                _storeId: { $ne: "" },
              },
            },
            { $unwind: "$ReplacementData" },
            {
              $addFields: {
                _productId: productIdExpr("$ReplacementData.productFrom"),
                _replBox: replacementFromBoxExpr,
              },
            },
            { $match: productIdOk },
            {
              $group: {
                _id: { storeId: "$_storeId", productId: "$_productId" },
                throughStart: bucketSum(
                  "$_replDate",
                  "$_replBox",
                  throughStartFrom,
                  throughStartTo,
                ),
                period: bucketSum(
                  "$_replDate",
                  "$_replBox",
                  periodFrom,
                  periodTo,
                ),
              },
            },
          ]),
    ]);

    return {
      rc,
      purchase,
      sales,
      dc,
      salesReturn,
      purchaseReturn,
      adjustment,
      transferOut: mergeQtyBuckets(transferOutFromTout, transferOutFromTin),
      transferIn: mergeQtyBuckets(transferInFromTout, transferInFromTin),
      // Fresh: productTo leaves TotalProduct. Damage: productFrom enters DamageProduct.
      replacement: wantDamageOnly ? replacementDamage : replacementFresh,
      replacementMode: wantDamageOnly ? "damageIn" : "freshOut",
    };
  },
};
