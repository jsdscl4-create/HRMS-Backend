import mongoose from "mongoose";
import { OrderDc } from "../../../distributor/deliveryChallan/deliveryChallan.model.js";
import { OpeningInventory } from "../../../setups/openings/openingInventory/openingInventory.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { PurchaseInvoice } from "../../../transactions/purchaseInovice/purchaseInvoice.model.js";
import { PurchaseReturn } from "../../../transactions/purchaseReturn/purchaseReturn.model.js";
import { Rc } from "../../../transactions/rc/rc.model.js";
import { SalesInvoiceReturn } from "../../../transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import { StockAdjustment } from "../../../transactions/stockAdjustment/stockAdjustment.model.js";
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

const rcProductExpr = {
  $ifNull: ["$RcData.product", "$RcData.productId"],
};
const rcBoxExpr = lineBoxExpr("$RcData.totalBox", "$RcData.box");
const purchaseBoxExpr = lineBoxExpr(
  "$PurchaseData.totalBox",
  "$PurchaseData.box",
);
const salesReturnBoxExpr = lineBoxExpr(
  "$_returnLines.totalBox",
  "$_returnLines.box",
);
const purchaseReturnBoxExpr = lineBoxExpr(
  "$PurchaseReturnData.totalBox",
  "$PurchaseReturnData.box",
);

const productIdOk = {
  _productId: { $nin: [null, "", "null", "undefined"] },
};

export const StockFlowRepository = {
  findOpeningForFy: async (fyStart) => {
    // DateStart/DateEnd are strings — operators need mongoose.trusted (Mongoose 9).
    const docs = await OpeningInventory.find({
      DateStart: mongoose.trusted({ $lte: fyStart }),
      DateEnd: mongoose.trusted({ $gte: fyStart }),
    })
      .select("DateStart DateEnd InvoetoryData")
      .sort({ DateStart: -1 })
      .lean();
    return docs[0] || null;
  },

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
  }) => {
    const wantFresh = damage === "Fresh";
    const wantDamageOnly = damage === "Damage";

    const rcPostedMatch = { PostStatus: { $ne: "false" } };
    // Legacy typo "Deliverd" + current enum "Delivered"
    const dcDeliveredMatch = {
      PostStatus: { $in: ["Invoiced", "Deliverd", "Delivered"] },
    };
    const returnPostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };
    const purchasePostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };
    const adjPostedMatch = {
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
      dc,
      salesReturn,
      purchaseReturn,
      adjustment,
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
            _rcBox: rcBoxExpr,
          },
        },
        { $match: productIdOk },
        {
          $group: {
            _id: { storeId: "$_storeId", productId: "$_productId" },
            throughStart: bucketSum(
              "$_rcDate",
              "$_rcBox",
              throughStartFrom,
              throughStartTo,
            ),
            period: bucketSum("$_rcDate", "$_rcBox", periodFrom, periodTo),
          },
        },
      ]),

      // Purchase Box — period only, display only
      agg(PurchaseInvoice, [
        {
          $match: {
            ...purchasePostedMatch,
            ...storeMatch(storeIds),
            PurchaseInvoiceDate: {
              $gte: String(periodFrom),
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
            _piDate: { $gte: periodFrom, $lte: periodTo },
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
            period: { $sum: "$_piBox" },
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
    ]);

    return { rc, purchase, dc, salesReturn, purchaseReturn, adjustment };
  },
};
