import mongoose from "mongoose";
import { PurchaseInvoice } from "../../../transactions/purchaseInovice/purchaseInvoice.model.js";
import { PurchaseReturn } from "../../../transactions/purchaseReturn/purchaseReturn.model.js";
import { Rc } from "../../../transactions/rc/rc.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../../../transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import { InventoryTransferIn } from "../../../transactions/transferIn/transferIn.model.js";
import { InventoryTransferOut } from "../../../transactions/transferOut/transferOut.model.js";
import { StockAdjustment } from "../../../transactions/stockAdjustment/stockAdjustment.model.js";
import { StockReplacement } from "../../../transactions/stockReplacement/stockReplacement.model.js";
import { OrderDc } from "../../../distributor/deliveryChallan/deliveryChallan.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { Location } from "../../../setups/userSetups/location/location.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { OpeningInventory } from "../../../setups/openings/openingInventory/openingInventory.model.js";
import { objectIdIn, toObjectId } from "../../../../utils/objectId.js";
import { idVariants } from "../../../../utils/stockFlow.js";

const AGG_OPTS = { allowDiskUse: true };

const toDouble = (path) => ({
  $convert: { input: path, to: "double", onError: 0, onNull: 0 },
});

/** Prefer totalBox; fall back to box (old sales/purchase return). */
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

const purchaseReturnBoxExpr = lineBoxExpr(
  "$PurchaseReturnData.totalBox",
  "$PurchaseReturnData.box",
);
const salesReturnBoxExpr = lineBoxExpr(
  "$SalesReturnData.totalBox",
  "$SalesReturnData.box",
);

/** Normalize date / ISO string → YYYY-MM-DD (old StockFlowReportControllar). */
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

/** Sum qty only when date is inside [from, to] (inclusive). */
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

/** Old getStockFlowReport: Store only (ObjectId + string for legacy docs). */
const storeMatch = (storeIds, field = "Store") => {
  const ids = (storeIds || [])
    .flatMap((id) => idVariants(id) || [])
    .filter(Boolean);
  if (!ids.length) return {};
  return { [field]: { $in: ids } };
};

const isPostedOrTruthy = {
  PostStatus: { $nin: [false, "false", "False", "FALSE"] },
};

const emptyBuckets = () => ({
  purchase: [],
  rc: [],
  sale: [],
  dc: [],
  salesReturn: [],
  purchaseReturn: [],
  transferOut: [],
  transferIn: [],
  replacementFrom: [],
  replacementBefore: [],
  adjustment: [],
});

export const StockFlowRepository = {
  findLocationById: (id) => {
    const objectId = toObjectId(id);
    if (!objectId) return Promise.resolve(null);
    return Location.findById(objectId).lean();
  },

  findStoresByIds: (ids) => {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return Promise.resolve([]);
    return Store.find({ _id: idFilter }).lean();
  },

  /** Old opening lookup — no softDelete filter (legacy docs omit the field). */
  findOpeningInventoryForDate: async (day) => {
    const docs = await OpeningInventory.find({
      DateStart: mongoose.trusted({ $lte: day }),
      DateEnd: mongoose.trusted({ $gte: day }),
    })
      .select("DateStart DateEnd InvoetoryData")
      .lean();
    return docs[0] || null;
  },

  findSkusByIds: (ids) => {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return Promise.resolve([]);
    return Sku.find({ _id: idFilter })
      .select(
        "ProductName code mastercode salesFlowRef BoxinCarton PcsinBox TPSale RetailPrice",
      )
      .lean();
  },

  /**
   * Fast path — same as JS-ERP getStockFlowReport:
   * one pass per collection with pre / open / period buckets.
   */
  loadStockFlowBuckets: async ({
    stores,
    preFrom,
    preTo,
    openFrom,
    openTo,
    periodFrom,
    periodTo,
    rangeEnd,
    fyStart,
  }) => {
    if (!periodFrom || !periodTo || periodFrom > periodTo) {
      return emptyBuckets();
    }

    const storeIds = (stores || []).map(String).filter(Boolean);
    const transferInOpenOk = Boolean(openFrom && openTo);

    const agg = (Model, pipeline) =>
      Model.collection.aggregate(pipeline, AGG_OPTS).toArray();

    const [
      purchase,
      rc,
      sale,
      dc,
      salesReturn,
      purchaseReturn,
      transferOut,
      transferIn,
      replacementFrom,
      replacementBefore,
      adjustment,
    ] = await Promise.all([
      // Purchase — no PostStatus (same as old)
      agg(PurchaseInvoice, [
          {
            $match: {
              PurchaseInvoiceDate: { $gte: preFrom, $lte: rangeEnd },
              ...storeMatch(storeIds),
            },
          },
          { $unwind: "$PurchaseData" },
          {
            $group: {
              _id: "$PurchaseData.product",
              pre: bucketSum(
                "$PurchaseInvoiceDate",
                toDouble("$PurchaseData.totalBox"),
                preFrom,
                preTo,
              ),
              open: bucketSum(
                "$PurchaseInvoiceDate",
                toDouble("$PurchaseData.totalBox"),
                openFrom,
                openTo,
              ),
              period: bucketSum(
                "$PurchaseInvoiceDate",
                toDouble("$PurchaseData.totalBox"),
                periodFrom,
                periodTo,
              ),
            },
          },
        ]),

      // RC — posted true only; date via $toDate then normalized
      agg(Rc, [
          {
            $match: {
              $expr: {
                $and: [
                  { $gte: [{ $toDate: "$RcDate" }, new Date(preFrom)] },
                  { $lte: [{ $toDate: "$RcDate" }, new Date(rangeEnd)] },
                ],
              },
              PostStatus: { $in: ["true", true] },
              ...storeMatch(storeIds),
            },
          },
          { $unwind: "$RcData" },
          {
            $addFields: {
              _rcDate: {
                $cond: [
                  { $eq: [{ $type: "$RcDate" }, "string"] },
                  "$RcDate",
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: { $toDate: "$RcDate" },
                    },
                  },
                ],
              },
            },
          },
          {
            $group: {
              _id: "$RcData.product",
              pre: bucketSum(
                "$_rcDate",
                toDouble("$RcData.totalBox"),
                preFrom,
                preTo,
              ),
              open: bucketSum(
                "$_rcDate",
                toDouble("$RcData.totalBox"),
                openFrom,
                openTo,
              ),
              period: bucketSum(
                "$_rcDate",
                toDouble("$RcData.totalBox"),
                periodFrom,
                periodTo,
              ),
            },
          },
        ]),

      // Sales — PostStatus true
      agg(SalesInvoice, [
          {
            $match: {
              SalesInvoiceDate: { $gte: preFrom, $lte: rangeEnd },
              ...storeMatch(storeIds),
              PostStatus: true,
            },
          },
          { $unwind: "$SalesData" },
          {
            $group: {
              _id: "$SalesData.product",
              pre: bucketSum(
                "$SalesInvoiceDate",
                toDouble("$SalesData.totalBox"),
                preFrom,
                preTo,
              ),
              open: bucketSum(
                "$SalesInvoiceDate",
                toDouble("$SalesData.totalBox"),
                openFrom,
                openTo,
              ),
              period: bucketSum(
                "$SalesInvoiceDate",
                toDouble("$SalesData.totalBox"),
                periodFrom,
                periodTo,
              ),
            },
          },
        ]),

      // DC — PostStatus !== "False"; DeliveredBox
      agg(OrderDc, [
          {
            $match: {
              DCDate: { $gte: preFrom, $lte: rangeEnd },
              ...storeMatch(storeIds),
              PostStatus: { $ne: "False" },
            },
          },
          { $unwind: "$DCData" },
          {
            $group: {
              _id: "$DCData.product",
              pre: bucketSum(
                "$DCDate",
                toDouble("$DCData.DeliveredBox"),
                preFrom,
                preTo,
              ),
              open: bucketSum(
                "$DCDate",
                toDouble("$DCData.DeliveredBox"),
                openFrom,
                openTo,
              ),
              period: bucketSum(
                "$DCDate",
                toDouble("$DCData.DeliveredBox"),
                periodFrom,
                periodTo,
              ),
            },
          },
        ]),

      // Sales Return — Fresh (Condition !== Damage); totalBox else box; ymd date
      agg(SalesInvoiceReturn, [
          {
            $match: {
              ...storeMatch(storeIds),
              ...isPostedOrTruthy,
              Condition: { $ne: "Damage" },
            },
          },
          { $addFields: { _srd: ymd("$SalesInvoiceReturnDate") } },
          { $match: { _srd: { $gte: preFrom, $lte: rangeEnd } } },
          { $unwind: "$SalesReturnData" },
          {
            $group: {
              _id: "$SalesReturnData.product",
              pre: bucketSum("$_srd", salesReturnBoxExpr, preFrom, preTo),
              open: bucketSum("$_srd", salesReturnBoxExpr, openFrom, openTo),
              period: bucketSum(
                "$_srd",
                salesReturnBoxExpr,
                periodFrom,
                periodTo,
              ),
            },
          },
        ]),

      // Purchase Return — Fresh only; totalBox else box; ymd date
      agg(PurchaseReturn, [
          {
            $match: {
              ...storeMatch(storeIds),
              PostStatus: { $in: [true, "true", "True"] },
            },
          },
          { $addFields: { _prd: ymd("$PurchaseReturnDate") } },
          { $match: { _prd: { $gte: preFrom, $lte: rangeEnd } } },
          { $unwind: "$PurchaseReturnData" },
          { $match: { "PurchaseReturnData.Condition": "Fresh" } },
          {
            $group: {
              _id: "$PurchaseReturnData.product",
              pre: bucketSum("$_prd", purchaseReturnBoxExpr, preFrom, preTo),
              open: bucketSum("$_prd", purchaseReturnBoxExpr, openFrom, openTo),
              period: bucketSum(
                "$_prd",
                purchaseReturnBoxExpr,
                periodFrom,
                periodTo,
              ),
            },
          },
        ]),

      // Transfer Out — StoreFrom
      agg(InventoryTransferOut, [
          {
            $match: {
              TransferOutDate: { $gte: preFrom, $lte: rangeEnd },
              ...storeMatch(storeIds, "StoreFrom"),
              ...isPostedOrTruthy,
            },
          },
          { $unwind: "$TransferData" },
          {
            $group: {
              _id: "$TransferData.product",
              pre: bucketSum(
                "$TransferOutDate",
                toDouble("$TransferData.totalBox"),
                preFrom,
                preTo,
              ),
              open: bucketSum(
                "$TransferOutDate",
                toDouble("$TransferData.totalBox"),
                openFrom,
                openTo,
              ),
              period: bucketSum(
                "$TransferOutDate",
                toDouble("$TransferData.totalBox"),
                periodFrom,
                periodTo,
              ),
            },
          },
        ]),

      // Transfer In — pre=Received; open/period=not-false; StoreTo
      agg(InventoryTransferIn, [
          {
            $match: {
              TransferInDate: { $gte: preFrom, $lte: rangeEnd },
              ...storeMatch(storeIds, "StoreTo"),
            },
          },
          { $unwind: "$TransferData" },
          {
            $group: {
              _id: "$TransferData.product",
              pre: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $gte: ["$TransferInDate", preFrom] },
                        { $lte: ["$TransferInDate", preTo] },
                        { $eq: ["$PostStatus", "Received"] },
                      ],
                    },
                    toDouble("$TransferData.totalBox"),
                    0,
                  ],
                },
              },
              open: transferInOpenOk
                ? {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $gte: ["$TransferInDate", openFrom] },
                            { $lte: ["$TransferInDate", openTo] },
                            { $ne: ["$PostStatus", false] },
                            { $ne: ["$PostStatus", "false"] },
                            { $ne: ["$PostStatus", "False"] },
                          ],
                        },
                        toDouble("$TransferData.totalBox"),
                        0,
                      ],
                    },
                  }
                : { $sum: 0 },
              period: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $gte: ["$TransferInDate", periodFrom] },
                        { $lte: ["$TransferInDate", periodTo] },
                        { $ne: ["$PostStatus", false] },
                        { $ne: ["$PostStatus", "false"] },
                        { $ne: ["$PostStatus", "False"] },
                      ],
                    },
                    toDouble("$TransferData.totalBox"),
                    0,
                  ],
                },
              },
            },
          },
        ]),

      // Replacement open/period — totalBoxesFrom / productFrom
      agg(StockReplacement, [
          {
            $match: {
              ReplacementDate: { $gte: openFrom || periodFrom, $lte: rangeEnd },
              ...storeMatch(storeIds),
              PostStatus: true,
            },
          },
          { $unwind: "$ReplacementData" },
          {
            $group: {
              _id: "$ReplacementData.productFrom",
              open: bucketSum(
                "$ReplacementDate",
                toDouble("$ReplacementData.totalBoxesFrom"),
                openFrom,
                openTo,
              ),
              period: bucketSum(
                "$ReplacementDate",
                toDouble("$ReplacementData.totalBoxesFrom"),
                periodFrom,
                periodTo,
              ),
            },
          },
        ]),

      // Replacement pre — totalBoxesTo
      agg(StockReplacement, [
          {
            $match: {
              ReplacementDate: {
                $gte: preFrom,
                $lte: preTo || preFrom,
              },
              ...storeMatch(storeIds),
              PostStatus: true,
            },
          },
          { $unwind: "$ReplacementData" },
          {
            $group: {
              _id: "$ReplacementData.productFrom",
              pre: { $sum: toDouble("$ReplacementData.totalBoxesTo") },
            },
          },
        ]),

      // Adjustments — productName key; ymd; open+period less/add
      agg(StockAdjustment, [
          {
            $match: {
              PostStatus: true,
              ...storeMatch(storeIds),
            },
          },
          { $addFields: { _adjDate: ymd("$AdjustmentDate") } },
          {
            $match: {
              _adjDate: { $gte: fyStart, $lte: rangeEnd },
            },
          },
          { $unwind: "$AdjustmentData" },
          {
            $group: {
              _id: "$AdjustmentData.productName",
              openLess: bucketSum(
                "$_adjDate",
                toDouble("$AdjustmentData.lessBox"),
                openFrom,
                openTo,
              ),
              openAdd: bucketSum(
                "$_adjDate",
                toDouble("$AdjustmentData.addBox"),
                openFrom,
                openTo,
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

    return {
      purchase,
      rc,
      sale,
      dc,
      salesReturn,
      purchaseReturn,
      transferOut,
      transferIn,
      replacementFrom,
      replacementBefore,
      adjustment,
    };
  },
};
