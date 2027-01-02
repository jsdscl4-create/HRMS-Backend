import mongoose from "mongoose";
import { OrderDc } from "../../../distributor/deliveryChallan/deliveryChallan.model.js";
import { OpeningInventory } from "../../../setups/openings/openingInventory/openingInventory.model.js";
import { Brand } from "../../../setups/productSetup/brand/brand.model.js";
import { Category } from "../../../setups/productSetup/category/category.model.js";
import { MasterSku } from "../../../setups/productSetup/masterSku/masterSku.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { Vendor } from "../../../setups/productSetup/vendor/vendor.model.js";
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
import { rcReportPostedValues } from "../../../../constants/RcReport.constants.js";
import { objectIdIn, toObjectId } from "../../../../utils/objectId.js";
import { DC_STOCK_FLOW_STATUSES } from "../../../../utils/stockFlow.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const AGG_OPTS = { allowDiskUse: true };

const toDouble = (path) => voucherAmountExpr(path);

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

/** Optional Location filter (scalar or array Location on docs). Empty → no filter. */
const locationMatch = (locationIds, field = "Location") => {
  const ids = idVariants(locationIds);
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
 * RC lines store ctn + loose box (often no totalBox). Convert like calcTotalBoxes:
 * totalBox if set, else (ctn|carton) × BoxinCarton + box.
 */
const rcBoxesFromLineExpr = (boxInCartonPath) => ({
  $let: {
    vars: {
      tb: toDouble("$RcData.totalBox"),
      ctn: toDouble({
        $ifNull: ["$RcData.ctn", { $ifNull: ["$RcData.carton", 0] }],
      }),
      box: toDouble("$RcData.box"),
      bic: {
        $let: {
          vars: { raw: toDouble(boxInCartonPath) },
          in: { $cond: [{ $gt: ["$$raw", 0] }, "$$raw", 1] },
        },
      },
    },
    in: {
      $cond: [
        { $gt: [{ $abs: "$$tb" }, 0] },
        "$$tb",
        { $add: [{ $multiply: ["$$ctn", "$$bic"] }, "$$box"] },
      ],
    },
  },
});

const purchaseBoxExpr = lineBoxExpr(
  "$PurchaseData.totalBox",
  "$PurchaseData.box",
);
const saleBoxExpr = lineBoxExpr("$SalesData.totalBox", "$SalesData.box");
const salesReturnBoxExpr = lineBoxExpr(
  "$SalesReturnData.totalBox",
  "$SalesReturnData.box",
);
const purchaseReturnBoxExpr = lineBoxExpr(
  "$PurchaseReturnData.totalBox",
  "$PurchaseReturnData.box",
);
const transferBoxExpr = toDouble("$TransferData.totalBox");
/** New controller: productFrom + totalBoxesTo, always subtracts. */
const replacementBoxExpr = toDouble("$ReplacementData.totalBoxesTo");

const productIdOk = {
  _productId: { $nin: [null, "", "null", "undefined"] },
};

const normalizeProductIds = (productIds) => [
  ...new Set(
    (Array.isArray(productIds) ? productIds : [])
      .map((id) => {
        const objectId = toObjectId(id);
        if (objectId) return String(objectId);
        return String(id || "").trim();
      })
      .filter((id) => id && id !== "null" && id !== "undefined"),
  ),
];

/** Full report keeps every product. Post check passes only invoice products. */
const productScopeMatch = (productIds) => {
  const ids = normalizeProductIds(productIds);
  if (!ids.length) return productIdOk;
  return { _productId: { $in: ids } };
};

/** Early string-date bounds for indexed fields (avoid full collection scan). */
const earlyDateMatch = (field, from, to) => {
  if (!from || !to) return {};
  return { [field]: { $gte: String(from), $lte: `${String(to)}\uffff` } };
};

const docsById = (docs = []) =>
  new Map((docs || []).map((doc) => [String(doc._id), doc]));

/**
 * Product has no Store field. Assignment is Vendor.Store, reached by
 * Product.MasterSKu → Brand → category → vendor. MasterSKu is often a string id.
 */
const attachVendorStores = async (products = []) => {
  if (!products.length) return products;

  const masterIds = [
    ...new Set(
      products.map((product) => String(product.MasterSKu || "").trim()).filter(Boolean),
    ),
  ];
  const masters = masterIds.length
    ? await MasterSku.find({ _id: { $in: idVariants(masterIds) } })
      .select("Brand")
      .lean()
    : [];
  const masterMap = docsById(masters);

  const brandIds = [
    ...new Set(masters.map((row) => String(row.Brand || "").trim()).filter(Boolean)),
  ];
  const brands = brandIds.length
    ? await Brand.find({ _id: { $in: idVariants(brandIds) } })
      .select("category")
      .lean()
    : [];
  const brandMap = docsById(brands);

  const categoryIds = [
    ...new Set(brands.map((row) => String(row.category || "").trim()).filter(Boolean)),
  ];
  const categories = categoryIds.length
    ? await Category.find({ _id: { $in: idVariants(categoryIds) } })
      .select("vendor")
      .lean()
    : [];
  const categoryMap = docsById(categories);

  const vendorIds = [
    ...new Set(
      categories.map((row) => String(row.vendor || "").trim()).filter(Boolean),
    ),
  ];
  const vendors = vendorIds.length
    ? await Vendor.find({ _id: { $in: idVariants(vendorIds) } })
      .select("Store")
      .lean()
    : [];
  const vendorMap = docsById(vendors);

  for (const product of products) {
    const master = masterMap.get(String(product.MasterSKu || ""));
    const brand = master ? brandMap.get(String(master.Brand || "")) : null;
    const category = brand ? categoryMap.get(String(brand.category || "")) : null;
    const vendor = category ? vendorMap.get(String(category.vendor || "")) : null;
    product.Store = Array.isArray(vendor?.Store) ? vendor.Store : [];
  }
  return products;
};

export const StockFlowRepository = {
  /** Opening book that covers the report start date (same as New Stock Flow). */
  findOpeningForStart: async (startDate) => {
    const day = String(startDate || "").slice(0, 10);
    const docs = await OpeningInventory.find({
      DateStart: mongoose.trusted({ $lte: day }),
      DateEnd: mongoose.trusted({ $gte: day }),
    })
      .select("DateStart DateEnd InvoetoryData")
      .sort({ DateStart: -1 })
      .lean();
    return docs[0] || null;
  },

  /** @deprecated Prefer findOpeningForStart */
  findOpeningForFy: async (fyStart) =>
    StockFlowRepository.findOpeningForStart(fyStart),

  findProducts: async (productIds) => {
    const ids = normalizeProductIds(productIds);
    const scoped = Array.isArray(productIds);
    const filter = scoped ? objectIdIn(ids) : null;
    const query = !scoped
      ? Sku.find({})
      : filter
        ? Sku.find({ _id: filter })
        : Sku.find({ _id: { $in: [] } });
    const products = await query
      .select(
        "ProductName BoxinCarton PcsinBox TPSale RetailPrice salesFlowRef code mastercode MasterSKu",
      )
      .lean();
    return attachVendorStores(products);
  },

  findStoresByIds: async (storeIds = []) => {
    const filter = objectIdIn(storeIds);
    if (!filter) {
      if (storeIds.length) return [];
      return Store.find({})
        .select("StoreName code StockWithoutTax Location")
        .lean();
    }
    return Store.find({ _id: filter })
      .select("StoreName code StockWithoutTax Location")
      .lean();
  },

  /**
   * Store ids that include the given location (supports Location ObjectId or ObjectId[]).
   * When restrictToStoreIds is non-empty, result is intersected with that list.
   */
  findStoreIdsForLocation: async (locationId, restrictToStoreIds = []) => {
    const locationOid = toObjectId(locationId);
    if (!locationOid) return [];
    const filter = { Location: locationOid };
    const storeFilter = objectIdIn(restrictToStoreIds);
    if (storeFilter) filter._id = storeFilter;
    else if (Array.isArray(restrictToStoreIds) && restrictToStoreIds.length) {
      return [];
    }
    const rows = await Store.find(filter).select("_id").lean();
    return rows.map((row) => String(row._id));
  },

  /**
   * Parallel movement buckets — aligned with NewStockFlowReportController.
   * Optimized: no per-line product $lookup; 2 transfer pipelines; early date match.
   */
  // loadBuckets: async ({
  //   storeIds,
  //   locationIds = [],
  //   preFrom,
  //   rangeEnd,
  //   throughStartFrom,
  //   throughStartTo,
  //   periodFrom,
  //   periodTo,
  //   damage,
  //   rcOpenFrom,
  //   purchaseOpenTo,
  //   /** When true (PCL / StockWithoutTax), skip Sales Invoice aggs. */
  //   skipSales = false,
  //   /** When true (non-PCL company stores), skip DC aggs. */
  //   skipDc = false,
  // }) => {
  //   const wantFresh = damage === "Fresh";
  //   const wantDamageOnly = damage === "Damage";
  //   const locIds = Array.isArray(locationIds)
  //     ? locationIds.map(String).filter(Boolean)
  //     : [];

  //   const rcThroughFrom = rcOpenFrom || throughStartFrom;
  //   const purchaseThroughTo = purchaseOpenTo || null;

  //   const rcPostedMatch = { PostStatus: { $ne: "false" } };
  //   // New controller: Invoiced + Deliverd (legacy typo). Keep Delivered too.
  //   const dcDeliveredMatch = {
  //     PostStatus: { $in: ["Invoiced", "Deliverd", "Delivered"] },
  //   };
  //   const returnPostedMatch = {
  //     PostStatus: { $in: [true, "true", "True"] },
  //   };
  //   const salesPostedMatch = {
  //     PostStatus: { $in: [true, "true", "True"] },
  //   };
  //   const adjPostedMatch = {
  //     PostStatus: { $in: [true, "true", "True"] },
  //   };
  //   // New: $nin false (includes Received / true / Post)
  //   const transferPostedMatch = {
  //     PostStatus: { $nin: [false, "false", "False"] },
  //   };
  //   const replacementPostedMatch = {
  //     PostStatus: { $in: [true, "true", "True"] },
  //   };

  //   const salesReturnCondition = wantFresh
  //     ? { Condition: { $ne: "Damage" } }
  //     : wantDamageOnly
  //       ? { Condition: "Damage" }
  //       : {};

  //   const agg = (Model, pipeline) =>
  //     Model.collection.aggregate(pipeline, AGG_OPTS).toArray();
  //   const [
  //     rc,
  //     purchase,
  //     sales,
  //     dc,
  //     salesReturn,
  //     purchaseReturn,
  //     adjustment,
  //     transferOut,
  //     transferIn,
  //     replacement,
  //   ] = await Promise.all([
  //     // RC — opening from cutover; period remaining uses RC
  //     agg(Rc, [
  //       {
  //         $match: {
  //           ...rcPostedMatch,
  //           ...storeMatch(storeIds),
  //           ...locationMatch(locIds),
  //           ...earlyDateMatch("RcDate", preFrom, rangeEnd),
  //         },
  //       },
  //       { $addFields: { _rcDate: ymd("$RcDate"), _storeId: storeIdExpr } },
  //       {
  //         $match: {
  //           _rcDate: { $gte: preFrom, $lte: rangeEnd },
  //           _storeId: { $ne: "" },
  //         },
  //       },
  //       { $unwind: "$RcData" },
  //       {
  //         $addFields: {
  //           _productId: productIdExpr({
  //             $ifNull: ["$RcData.product", "$RcData.productId"],
  //           }),
  //           _rcBox: rcBoxExpr,
  //         },
  //       },
  //       { $match: productIdOk },
  //       {
  //         $group: {
  //           _id: { storeId: "$_storeId", productId: "$_productId" },
  //           throughStart: bucketSum(
  //             "$_rcDate",
  //             "$_rcBox",
  //             rcThroughFrom,
  //             throughStartTo,
  //           ),
  //           period: bucketSum("$_rcDate", "$_rcBox", periodFrom, periodTo),
  //         },
  //       },
  //     ]),

  //     // Purchase — opening before cutover + period display (no PostStatus filter)
  //     agg(PurchaseInvoice, [
  //       {
  //         $match: {
  //           ...storeMatch(storeIds),
  //           ...locationMatch(locIds),
  //           ...earlyDateMatch("PurchaseInvoiceDate", preFrom, periodTo),
  //         },
  //       },
  //       {
  //         $addFields: {
  //           _piDate: ymd("$PurchaseInvoiceDate"),
  //           _storeId: storeIdExpr,
  //         },
  //       },
  //       {
  //         $match: {
  //           _piDate: { $gte: preFrom, $lte: periodTo },
  //           _storeId: { $ne: "" },
  //         },
  //       },
  //       { $unwind: "$PurchaseData" },
  //       {
  //         $addFields: {
  //           _productId: productIdExpr("$PurchaseData.product"),
  //           _piBox: purchaseBoxExpr,
  //         },
  //       },
  //       { $match: productIdOk },
  //       {
  //         $group: {
  //           _id: { storeId: "$_storeId", productId: "$_productId" },
  //           throughStart: bucketSum(
  //             "$_piDate",
  //             "$_piBox",
  //             throughStartFrom,
  //             purchaseThroughTo,
  //           ),
  //           period: bucketSum("$_piDate", "$_piBox", periodFrom, periodTo),
  //         },
  //       },
  //     ]),

  //     // Sales — company / non-PCL path (skip for Damage-only or PCL-only runs)
  //     wantDamageOnly || skipSales
  //       ? Promise.resolve([])
  //       : agg(SalesInvoice, [
  //         {
  //           $match: {
  //             ...salesPostedMatch,
  //             ...storeMatch(storeIds),
  //             ...locationMatch(locIds),
  //             ...earlyDateMatch("SalesInvoiceDate", preFrom, rangeEnd),
  //           },
  //         },
  //         {
  //           $addFields: {
  //             _saleDate: ymd("$SalesInvoiceDate"),
  //             _storeId: storeIdExpr,
  //           },
  //         },
  //         {
  //           $match: {
  //             _saleDate: { $gte: preFrom, $lte: rangeEnd },
  //             _storeId: { $ne: "" },
  //           },
  //         },
  //         { $unwind: "$SalesData" },
  //         {
  //           $addFields: {
  //             _productId: productIdExpr("$SalesData.product"),
  //             _saleBox: saleBoxExpr,
  //           },
  //         },
  //         {
  //           $match: {
  //             ...productIdOk,
  //             _saleBox: { $gt: 0 },
  //           },
  //         },
  //         {
  //           $group: {
  //             _id: { storeId: "$_storeId", productId: "$_productId" },
  //             throughStart: bucketSum(
  //               "$_saleDate",
  //               "$_saleBox",
  //               throughStartFrom,
  //               throughStartTo,
  //             ),
  //             period: bucketSum(
  //               "$_saleDate",
  //               "$_saleBox",
  //               periodFrom,
  //               periodTo,
  //             ),
  //           },
  //         },
  //       ]),

  //     // DC — distributor / PCL path (skip when non-PCL only)
  //     skipDc
  //       ? Promise.resolve([])
  //       : agg(OrderDc, [
  //         {
  //           $match: {
  //             ...dcDeliveredMatch,
  //             ...storeMatch(storeIds),
  //             ...locationMatch(locIds),
  //             ...earlyDateMatch("DCDate", preFrom, rangeEnd),
  //           },
  //         },
  //         {
  //           $addFields: {
  //             _dcDate: ymd("$DCDate"),
  //             _storeId: storeIdExpr,
  //           },
  //         },
  //         {
  //           $match: {
  //             _dcDate: { $gte: preFrom, $lte: rangeEnd },
  //             _storeId: { $ne: "" },
  //           },
  //         },
  //         { $unwind: "$DCData" },
  //         {
  //           $addFields: {
  //             _productId: productIdExpr("$DCData.product"),
  //             _dcBox: toDouble("$DCData.DeliveredBox"),
  //           },
  //         },
  //         {
  //           $match: {
  //             ...productIdOk,
  //             _dcBox: { $gt: 0 },
  //           },
  //         },
  //         {
  //           $group: {
  //             _id: { storeId: "$_storeId", productId: "$_productId" },
  //             throughStart: bucketSum(
  //               "$_dcDate",
  //               "$_dcBox",
  //               throughStartFrom,
  //               throughStartTo,
  //             ),
  //             period: bucketSum("$_dcDate", "$_dcBox", periodFrom, periodTo),
  //           },
  //         },
  //       ]),

  //     // Sales Return — New: SalesReturnData only + posted
  //     agg(SalesInvoiceReturn, [
  //       {
  //         $match: {
  //           ...storeMatch(storeIds),
  //           ...locationMatch(locIds),
  //           ...returnPostedMatch,
  //           ...salesReturnCondition,
  //           ...earlyDateMatch("SalesInvoiceReturnDate", preFrom, rangeEnd),
  //         },
  //       },
  //       {
  //         $addFields: {
  //           _srd: ymd("$SalesInvoiceReturnDate"),
  //           _storeId: storeIdExpr,
  //         },
  //       },
  //       {
  //         $match: {
  //           _srd: { $gte: preFrom, $lte: rangeEnd },
  //           _storeId: { $ne: "" },
  //         },
  //       },
  //       { $unwind: "$SalesReturnData" },
  //       {
  //         $addFields: {
  //           _productId: productIdExpr("$SalesReturnData.product"),
  //           _sretBox: salesReturnBoxExpr,
  //         },
  //       },
  //       { $match: productIdOk },
  //       {
  //         $group: {
  //           _id: { storeId: "$_storeId", productId: "$_productId" },
  //           throughStart: bucketSum(
  //             "$_srd",
  //             "$_sretBox",
  //             throughStartFrom,
  //             throughStartTo,
  //           ),
  //           period: bucketSum("$_srd", "$_sretBox", periodFrom, periodTo),
  //         },
  //       },
  //     ]),

  //     // Purchase Return — Fresh lines only
  //     agg(PurchaseReturn, [
  //       {
  //         $match: {
  //           ...storeMatch(storeIds),
  //           ...locationMatch(locIds),
  //           ...returnPostedMatch,
  //           ...earlyDateMatch("PurchaseReturnDate", preFrom, rangeEnd),
  //         },
  //       },
  //       {
  //         $addFields: {
  //           _prd: ymd("$PurchaseReturnDate"),
  //           _storeId: storeIdExpr,
  //         },
  //       },
  //       {
  //         $match: {
  //           _prd: { $gte: preFrom, $lte: rangeEnd },
  //           _storeId: { $ne: "" },
  //         },
  //       },
  //       { $unwind: "$PurchaseReturnData" },
  //       { $match: { "PurchaseReturnData.Condition": "Fresh" } },
  //       {
  //         $addFields: {
  //           _productId: productIdExpr("$PurchaseReturnData.product"),
  //           _pretBox: purchaseReturnBoxExpr,
  //         },
  //       },
  //       { $match: productIdOk },
  //       {
  //         $group: {
  //           _id: { storeId: "$_storeId", productId: "$_productId" },
  //           throughStart: bucketSum(
  //             "$_prd",
  //             "$_pretBox",
  //             throughStartFrom,
  //             throughStartTo,
  //           ),
  //           period: bucketSum("$_prd", "$_pretBox", periodFrom, periodTo),
  //         },
  //       },
  //     ]),

  //     agg(StockAdjustment, [
  //       {
  //         $match: {
  //           ...adjPostedMatch,
  //           ...storeMatch(storeIds),
  //           ...locationMatch(locIds),
  //           ...earlyDateMatch("AdjustmentDate", preFrom, rangeEnd),
  //         },
  //       },
  //       {
  //         $addFields: {
  //           _adjDate: ymd("$AdjustmentDate"),
  //           _storeId: storeIdExpr,
  //         },
  //       },
  //       {
  //         $match: {
  //           _adjDate: { $gte: preFrom, $lte: rangeEnd },
  //           _storeId: { $ne: "" },
  //         },
  //       },
  //       { $unwind: "$AdjustmentData" },
  //       {
  //         $addFields: {
  //           _productId: productIdExpr({
  //             $ifNull: [
  //               "$AdjustmentData.productName",
  //               {
  //                 $ifNull: [
  //                   "$AdjustmentData.product",
  //                   "$AdjustmentData.Product",
  //                 ],
  //               },
  //             ],
  //           }),
  //         },
  //       },
  //       { $match: productIdOk },
  //       {
  //         $group: {
  //           _id: { storeId: "$_storeId", productId: "$_productId" },
  //           throughStartLess: bucketSum(
  //             "$_adjDate",
  //             toDouble("$AdjustmentData.lessBox"),
  //             throughStartFrom,
  //             throughStartTo,
  //           ),
  //           throughStartAdd: bucketSum(
  //             "$_adjDate",
  //             toDouble("$AdjustmentData.addBox"),
  //             throughStartFrom,
  //             throughStartTo,
  //           ),
  //           periodLess: bucketSum(
  //             "$_adjDate",
  //             toDouble("$AdjustmentData.lessBox"),
  //             periodFrom,
  //             periodTo,
  //           ),
  //           periodAdd: bucketSum(
  //             "$_adjDate",
  //             toDouble("$AdjustmentData.addBox"),
  //             periodFrom,
  //             periodTo,
  //           ),
  //         },
  //       },
  //     ]),

  //     // Transfer Out — New: StoreFrom only, PostStatus $nin false
  //     agg(InventoryTransferOut, [
  //       {
  //         $match: {
  //           ...transferPostedMatch,
  //           ...storeMatch(storeIds, "StoreFrom"),
  //           ...locationMatch(locIds, "LocationFrom"),
  //           ...earlyDateMatch("TransferOutDate", preFrom, rangeEnd),
  //         },
  //       },
  //       {
  //         $addFields: {
  //           _toutDate: ymd("$TransferOutDate"),
  //           _storeId: {
  //             $toString: { $ifNull: ["$StoreFrom", ""] },
  //           },
  //         },
  //       },
  //       {
  //         $match: {
  //           _toutDate: { $gte: preFrom, $lte: rangeEnd },
  //           _storeId: { $ne: "" },
  //         },
  //       },
  //       { $unwind: "$TransferData" },
  //       {
  //         $addFields: {
  //           _productId: productIdExpr("$TransferData.product"),
  //           _toutBox: transferBoxExpr,
  //         },
  //       },
  //       { $match: productIdOk },
  //       {
  //         $group: {
  //           _id: { storeId: "$_storeId", productId: "$_productId" },
  //           throughStart: bucketSum(
  //             "$_toutDate",
  //             "$_toutBox",
  //             throughStartFrom,
  //             throughStartTo,
  //           ),
  //           period: bucketSum("$_toutDate", "$_toutBox", periodFrom, periodTo),
  //         },
  //       },
  //     ]),

  //     // Transfer In — New: StoreTo; throughStart only when Received
  //     agg(InventoryTransferIn, [
  //       {
  //         $match: {
  //           ...transferPostedMatch,
  //           ...storeMatch(storeIds, "StoreTo"),
  //           ...locationMatch(locIds, "LocationTo"),
  //           ...earlyDateMatch("TransferInDate", preFrom, rangeEnd),
  //         },
  //       },
  //       {
  //         $addFields: {
  //           _tinDate: ymd("$TransferInDate"),
  //           _storeId: {
  //             $toString: { $ifNull: ["$StoreTo", ""] },
  //           },
  //         },
  //       },
  //       {
  //         $match: {
  //           _tinDate: { $gte: preFrom, $lte: rangeEnd },
  //           _storeId: { $ne: "" },
  //         },
  //       },
  //       { $unwind: "$TransferData" },
  //       {
  //         $addFields: {
  //           _productId: productIdExpr("$TransferData.product"),
  //           _tinBox: transferBoxExpr,
  //         },
  //       },
  //       { $match: productIdOk },
  //       {
  //         $group: {
  //           _id: { storeId: "$_storeId", productId: "$_productId" },
  //           throughStart: bucketSum(
  //             "$_tinDate",
  //             {
  //               $cond: [
  //                 { $eq: ["$PostStatus", "Received"] },
  //                 "$_tinBox",
  //                 0,
  //               ],
  //             },
  //             throughStartFrom,
  //             throughStartTo,
  //           ),
  //           period: bucketSum("$_tinDate", "$_tinBox", periodFrom, periodTo),
  //         },
  //       },
  //     ]),

  //     // Replacement — New: productFrom + totalBoxesTo (always subtract in formula)
  //     agg(StockReplacement, [
  //       {
  //         $match: {
  //           ...replacementPostedMatch,
  //           ...storeMatch(storeIds),
  //           ...locationMatch(locIds),
  //           ...earlyDateMatch("ReplacementDate", preFrom, rangeEnd),
  //         },
  //       },
  //       {
  //         $addFields: {
  //           _replDate: ymd("$ReplacementDate"),
  //           _storeId: storeIdExpr,
  //         },
  //       },
  //       {
  //         $match: {
  //           _replDate: { $gte: preFrom, $lte: rangeEnd },
  //           _storeId: { $ne: "" },
  //         },
  //       },
  //       { $unwind: "$ReplacementData" },
  //       {
  //         $addFields: {
  //           _productId: productIdExpr("$ReplacementData.productFrom"),
  //           _replBox: replacementBoxExpr,
  //         },
  //       },
  //       { $match: productIdOk },
  //       {
  //         $group: {
  //           _id: { storeId: "$_storeId", productId: "$_productId" },
  //           throughStart: bucketSum(
  //             "$_replDate",
  //             "$_replBox",
  //             throughStartFrom,
  //             throughStartTo,
  //           ),
  //           period: bucketSum(
  //             "$_replDate",
  //             "$_replBox",
  //             periodFrom,
  //             periodTo,
  //           ),
  //         },
  //       },
  //     ]),
  //   ]);

  //   return {
  //     rc,
  //     purchase,
  //     sales,
  //     dc,
  //     salesReturn,
  //     purchaseReturn,
  //     adjustment,
  //     transferOut,
  //     transferIn,
  //     replacement,
  //     // Always subtract (NewStockFlow). Damage view still uses productFrom qty.
  //     replacementMode: "freshOut",
  //   };
  // },
  loadBuckets: async ({
    storeIds,
    locationIds = [],
    preFrom,
    rangeEnd,
    throughStartFrom,
    throughStartTo,
    periodFrom,
    periodTo,
    damage,
    rcOpenFrom,
    purchaseOpenTo,
    /** When true (PCL / StockWithoutTax), skip Sales Invoice aggs. */
    skipSales = false,
    /** When true (non-PCL company stores), skip DC aggs. */
    skipDc = false,
    /** When set, aggregates only these products. Omit for the full report. */
    productIds,
    /**
     * When true, Internal Transfers (stored only in InventoryTransferOut, with
     * StoreTo / LocationTo) are also counted as Transfer In at the destination.
     * Opt-in so other reports that call loadBuckets are not affected.
     */
    includeInternalIn = false,
  }) => {
    const wantFresh = damage === "Fresh";
    const wantDamageOnly = damage === "Damage";
    const locIds = Array.isArray(locationIds)
      ? locationIds.map(String).filter(Boolean)
      : [];

    const rcThroughFrom = rcOpenFrom || throughStartFrom;
    const purchaseThroughTo = purchaseOpenTo || null;

    // TransferType value used by Internal Transfer documents in InventoryTransferOut.
    const INTERNAL_TRANSFER_TYPE = "Internal Transfer";

    // Unpost stores boolean false. Legacy rows use string "false".
    // $ne: "false" still matches boolean false, so only posted values count.
    const rcPostedMatch = { PostStatus: { $in: rcReportPostedValues } };
    // Pending DC already cuts stock. Deliverd is the legacy spelling.
    const dcDeliveredMatch = {
      PostStatus: { $in: DC_STOCK_FLOW_STATUSES },
    };
    const returnPostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };
    const salesPostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };
    const adjPostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };
    // New: $nin false (includes Received / true / Post)
    const transferPostedMatch = {
      PostStatus: { $nin: [false, "false", "False"] },
    };
    const replacementPostedMatch = {
      PostStatus: { $in: [true, "true", "True"] },
    };

    const salesReturnCondition = wantFresh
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
      transferOut,
      transferIn,
      transferInInternal,
      replacement,
    ] = await Promise.all([
      // RC — opening from cutover; period remaining uses RC
      agg(Rc, [
        {
          $match: {
            ...rcPostedMatch,
            ...storeMatch(storeIds),
            ...locationMatch(locIds),
            ...earlyDateMatch("RcDate", preFrom, rangeEnd),
          },
        },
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
            _productId: productIdExpr({
              $ifNull: ["$RcData.product", "$RcData.productId"],
            }),
          },
        },
        { $match: productScopeMatch(productIds) },
        {
          $lookup: {
            from: Sku.collection.collectionName,
            let: { pidStr: "$_productId" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: [{ $toString: "$_id" }, "$$pidStr"] },
                },
              },
              { $project: { _id: 0, BoxinCarton: 1 } },
              { $limit: 1 },
            ],
            as: "_skuPack",
          },
        },
        {
          $addFields: {
            _rcBox: rcBoxesFromLineExpr({
              $ifNull: [{ $arrayElemAt: ["$_skuPack.BoxinCarton", 0] }, 0],
            }),
          },
        },
        {
          $group: {
            _id: { storeId: "$_storeId", productId: "$_productId" },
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

      // Purchase — opening before cutover + period display (no PostStatus filter)
      agg(PurchaseInvoice, [
        {
          $match: {
            ...storeMatch(storeIds),
            ...locationMatch(locIds),
            ...earlyDateMatch("PurchaseInvoiceDate", preFrom, periodTo),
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
        { $match: productScopeMatch(productIds) },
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

      // Sales — company / non-PCL path (skip for Damage-only or PCL-only runs)
      wantDamageOnly || skipSales
        ? Promise.resolve([])
        : agg(SalesInvoice, [
          {
            $match: {
              ...salesPostedMatch,
              ...storeMatch(storeIds),
              ...locationMatch(locIds),
              ...earlyDateMatch("SalesInvoiceDate", preFrom, rangeEnd),
            },
          },
          {
            $addFields: {
              _saleDate: ymd("$SalesInvoiceDate"),
              _storeId: storeIdExpr,
            },
          },
          {
            $match: {
              _saleDate: { $gte: preFrom, $lte: rangeEnd },
              _storeId: { $ne: "" },
            },
          },
          { $unwind: "$SalesData" },
          {
            $addFields: {
              _productId: productIdExpr("$SalesData.product"),
              _saleBox: saleBoxExpr,
            },
          },
          {
            $match: {
              ...productScopeMatch(productIds),
              _saleBox: { $gt: 0 },
            },
          },
          {
            $group: {
              _id: { storeId: "$_storeId", productId: "$_productId" },
              throughStart: bucketSum(
                "$_saleDate",
                "$_saleBox",
                throughStartFrom,
                throughStartTo,
              ),
              period: bucketSum(
                "$_saleDate",
                "$_saleBox",
                periodFrom,
                periodTo,
              ),
            },
          },
        ]),

      // DC — distributor / PCL path (skip when non-PCL only)
      skipDc
        ? Promise.resolve([])
        : agg(OrderDc, [
          {
            $match: {
              ...dcDeliveredMatch,
              ...storeMatch(storeIds),
              ...locationMatch(locIds),
              ...earlyDateMatch("DCDate", preFrom, rangeEnd),
            },
          },
          {
            $addFields: {
              _dcDate: ymd("$DCDate"),
              _storeId: storeIdExpr,
            },
          },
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
              ...productScopeMatch(productIds),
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

      // Sales Return — new docs write SalesData; legacy used SalesReturnData.
      // DSF + Stock Flow both read this bucket via loadBuckets.
      agg(SalesInvoiceReturn, [
        {
          $match: {
            ...storeMatch(storeIds),
            ...locationMatch(locIds),
            ...returnPostedMatch,
            ...salesReturnCondition,
            ...earlyDateMatch("SalesInvoiceReturnDate", preFrom, rangeEnd),
          },
        },
        {
          $addFields: {
            _srd: ymd("$SalesInvoiceReturnDate"),
            _storeId: storeIdExpr,
            _returnLines: {
              $let: {
                vars: {
                  modern: {
                    $cond: [
                      { $isArray: "$SalesData" },
                      "$SalesData",
                      [],
                    ],
                  },
                  legacy: {
                    $cond: [
                      { $isArray: "$SalesReturnData" },
                      "$SalesReturnData",
                      [],
                    ],
                  },
                },
                in: {
                  $cond: [
                    { $gt: [{ $size: "$$modern" }, 0] },
                    "$$modern",
                    "$$legacy",
                  ],
                },
              },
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
            _sretBox: lineBoxExpr(
              "$_returnLines.totalBox",
              "$_returnLines.box",
            ),
          },
        },
        {
          $match: {
            ...productScopeMatch(productIds),
            _sretBox: { $gt: 0 },
          },
        },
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

      // Purchase Return — Fresh lines only
      agg(PurchaseReturn, [
        {
          $match: {
            ...storeMatch(storeIds),
            ...locationMatch(locIds),
            ...returnPostedMatch,
            ...earlyDateMatch("PurchaseReturnDate", preFrom, rangeEnd),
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
        { $match: productScopeMatch(productIds) },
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
            ...adjPostedMatch,
            ...storeMatch(storeIds),
            ...locationMatch(locIds),
            ...earlyDateMatch("AdjustmentDate", preFrom, rangeEnd),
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
                "$AdjustmentData.productName",
                {
                  $ifNull: [
                    "$AdjustmentData.product",
                    "$AdjustmentData.Product",
                  ],
                },
              ],
            }),
          },
        },
        { $match: productScopeMatch(productIds) },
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

      // Transfer Out — New: StoreFrom only, PostStatus $nin false
      agg(InventoryTransferOut, [
        {
          $match: {
            ...transferPostedMatch,
            ...storeMatch(storeIds, "StoreFrom"),
            ...locationMatch(locIds, "LocationFrom"),
            ...earlyDateMatch("TransferOutDate", preFrom, rangeEnd),
          },
        },
        {
          $addFields: {
            _toutDate: ymd("$TransferOutDate"),
            _storeId: {
              $toString: { $ifNull: ["$StoreFrom", ""] },
            },
          },
        },
        {
          $match: {
            _toutDate: { $gte: preFrom, $lte: rangeEnd },
            _storeId: { $ne: "" },
          },
        },
        { $unwind: "$TransferData" },
        {
          $addFields: {
            _productId: productIdExpr("$TransferData.product"),
            _toutBox: transferBoxExpr,
          },
        },
        { $match: productScopeMatch(productIds) },
        {
          $group: {
            _id: { storeId: "$_storeId", productId: "$_productId" },
            throughStart: bucketSum(
              "$_toutDate",
              "$_toutBox",
              throughStartFrom,
              throughStartTo,
            ),
            period: bucketSum("$_toutDate", "$_toutBox", periodFrom, periodTo),
          },
        },
      ]),

      // Transfer In — New: StoreTo; throughStart only when Received
      agg(InventoryTransferIn, [
        {
          $match: {
            ...transferPostedMatch,
            ...storeMatch(storeIds, "StoreTo"),
            ...locationMatch(locIds, "LocationTo"),
            ...earlyDateMatch("TransferInDate", preFrom, rangeEnd),
          },
        },
        {
          $addFields: {
            _tinDate: ymd("$TransferInDate"),
            _storeId: {
              $toString: { $ifNull: ["$StoreTo", ""] },
            },
          },
        },
        {
          $match: {
            _tinDate: { $gte: preFrom, $lte: rangeEnd },
            _storeId: { $ne: "" },
          },
        },
        { $unwind: "$TransferData" },
        {
          $addFields: {
            _productId: productIdExpr("$TransferData.product"),
            _tinBox: transferBoxExpr,
          },
        },
        { $match: productScopeMatch(productIds) },
        {
          $group: {
            _id: { storeId: "$_storeId", productId: "$_productId" },
            throughStart: bucketSum(
              "$_tinDate",
              {
                $cond: [
                  { $eq: ["$PostStatus", "Received"] },
                  "$_tinBox",
                  0,
                ],
              },
              throughStartFrom,
              throughStartTo,
            ),
            period: bucketSum("$_tinDate", "$_tinBox", periodFrom, periodTo),
          },
        },
      ]),

      // Legacy Internal Transfer IN — only when includeInternalIn is true.
      // New flow: Internal TO post auto-creates InventoryTransferIn; leave
      // includeInternalIn false or Transfer In doubles (TI + TO@StoreTo).
      includeInternalIn
        ? agg(InventoryTransferOut, [
          {
            $match: {
              ...transferPostedMatch,
              TransferType: INTERNAL_TRANSFER_TYPE,
              ...storeMatch(storeIds, "StoreTo"),
              ...locationMatch(locIds, "LocationTo"),
              ...earlyDateMatch("TransferOutDate", preFrom, rangeEnd),
            },
          },
          {
            $addFields: {
              _tinDate: ymd("$TransferOutDate"),
              _storeId: {
                $toString: { $ifNull: ["$StoreTo", ""] },
              },
            },
          },
          {
            $match: {
              _tinDate: { $gte: preFrom, $lte: rangeEnd },
              _storeId: { $ne: "" },
            },
          },
          { $unwind: "$TransferData" },
          {
            $addFields: {
              _productId: productIdExpr("$TransferData.product"),
              _tinBox: transferBoxExpr,
            },
          },
          { $match: productScopeMatch(productIds) },
          {
            $group: {
              _id: { storeId: "$_storeId", productId: "$_productId" },
              throughStart: bucketSum(
                "$_tinDate",
                "$_tinBox",
                throughStartFrom,
                throughStartTo,
              ),
              period: bucketSum(
                "$_tinDate",
                "$_tinBox",
                periodFrom,
                periodTo,
              ),
            },
          },
        ])
        : Promise.resolve([]),

      // Replacement — New: productFrom + totalBoxesTo (always subtract in formula)
      agg(StockReplacement, [
        {
          $match: {
            ...replacementPostedMatch,
            ...storeMatch(storeIds),
            ...locationMatch(locIds),
            ...earlyDateMatch("ReplacementDate", preFrom, rangeEnd),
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
            _replBox: replacementBoxExpr,
          },
        },
        { $match: productScopeMatch(productIds) },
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
      transferOut,
      transferIn,
      transferInInternal,
      replacement,
      // Always subtract (NewStockFlow). Damage view still uses productFrom qty.
      replacementMode: "freshOut",
    };
  },
};
