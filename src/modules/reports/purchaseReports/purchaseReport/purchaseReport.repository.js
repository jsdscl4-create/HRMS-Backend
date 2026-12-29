import mongoose from "mongoose";
import { PurchaseInvoice } from "../../../transactions/purchaseInovice/purchaseInvoice.model.js";
import { idMatchList, toObjectId } from "../../../../utils/objectId.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

/**
 * Legacy purchase invoices store Vendor/Store/Location as id strings.
 * Newer docs may store ObjectIds. Match both.
 */
const idEq = (field, value) => {
  const list = Array.isArray(value) ? value : [value];
  const values = [];
  for (const item of list) {
    const text = String(item || "").trim();
    if (!text) continue;
    values.push(text);
    const objectId = toObjectId(text);
    if (objectId) values.push(objectId);
  }
  if (!values.length) return null;
  return { [field]: mongoose.trusted({ $in: values }) };
};

const buildMatch = ({
  startDate,
  endDate,
  vendor,
  store,
  storeIds,
  location,
  postStatus,
  type,
}) => {
  const match = {
    PurchaseInvoiceDate: mongoose.trusted({
      $gte: String(startDate),
      $lte: String(endDate),
    }),
  };
  // Object.assign ignores null (idEq returns null when the filter is empty)
  Object.assign(
    match,
    idEq("Vendor", vendor),
    idEq("Store", storeIds?.length ? storeIds : store),
    idEq("Location", location)
  );
  if (typeof postStatus === "boolean") match.PostStatus = postStatus;
  if (type) match.Type = type;
  return match;
};

// $sum ignores strings -> $convert keeps totals correct if amounts are stored as strings.
// Trim first: legacy header Discount/GST values sometimes have leading spaces
// (e.g. " 133265.666"), which make $convert fail and return 0.
const num = (path) => voucherAmountExpr({
      $cond: [
        { $eq: [{ $type: path }, "string"] },
        { $trim: { input: path } },
        path,
      ],
    });

// total key -> field inside PurchaseData (real schema names, typos included)
const SUM_FIELDS = {
  totalBox: "totalBox",
  gst: "Gst",
  discount: "discount",
  grossAmount: "GrossAmount",
  netAmount: "netAmunt",
  inclGstAmnt: "inclGstAmnt",
  valueAfterDiscount: "ValueAfterDiscout",
  valueWithGst: "ValuewithGst",
  netAmountWithAdvanceTax: "netAmuntWithAdvnaceTax",
};

const sumKeys = Object.keys(SUM_FIELDS);
const perInvoiceSums = Object.fromEntries(
  sumKeys.map((k) => [k, { $sum: num(`$PurchaseData.${SUM_FIELDS[k]}`) }])
);
const rollUpSums = Object.fromEntries(
  sumKeys.map((k) => [k, { $sum: `$${k}` }])
);
const roundedSums = Object.fromEntries(
  sumKeys.map((k) => [k, { $round: [`$${k}`, 2] }])
);

// same collections + projections as the old $lookup stages
const DIMENSIONS = [
  {
    idKey: "productId",
    docKey: "productDoc",
    collection: "products",
    projection: {
      code: 1,
      ProductName: 1,
      mastercode: 1,
      salesFlowRef: 1,
      HSCODE: 1,
      GRAM: 1,
    },
  },
  {
    idKey: "vendorId",
    docKey: "vendorDoc",
    collection: "vendors",
    projection: { code: 1, VendorName: 1, ShortCode: 1 },
  },
  {
    idKey: "storeId",
    docKey: "storeDoc",
    collection: "stores",
    projection: { code: 1, StoreName: 1 },
  },
  {
    idKey: "locationId",
    docKey: "locationDoc",
    collection: "locations",
    projection: { code: 1, LocationName: 1 },
  },
];

/**
 * Instead of 4 $lookup stages that run for EVERY unwound line,
 * fetch each dimension once with a single indexed $in query
 * (only for the lines that are actually returned, i.e. the current page).
 */
const attachDimensions = async (lines) => {
  const db = mongoose.connection.db;

  // string id or ObjectId -> ObjectId, cached because ids repeat heavily
  const cache = new Map();
  const oid = (v) => {
    const key = String(v ?? "").trim();
    if (!key) return null;
    if (!cache.has(key)) cache.set(key, toObjectId(key) || null);
    return cache.get(key);
  };

  for (const l of lines) {
    for (const { idKey } of DIMENSIONS) l[idKey] = oid(l[idKey]);
  }

  await Promise.all(
    DIMENSIONS.map(async ({ idKey, docKey, collection, projection }) => {
      const unique = new Map();
      for (const l of lines) {
        if (l[idKey]) unique.set(String(l[idKey]), l[idKey]);
      }
      if (!unique.size) return;

      const docs = await db
        .collection(collection)
        .find({ _id: { $in: idMatchList([...unique.keys()]) } }, { projection })
        .toArray();
      const byId = new Map(docs.map((d) => [String(d._id), d]));

      for (const l of lines) {
        if (l[idKey]) l[docKey] = byId.get(String(l[idKey]));
      }
    })
  );
};

/**
 * Line-level purchase dump for a date window.
 * match -> sort (index) -> slim project -> unwind -> skip/limit -> final project
 */
export class PurchaseReportRepository {
  async findPurchaseLines(filters, { skip = 0, limit = 0 } = {}) {
    const pipeline = [
      { $match: buildMatch(filters) },
      // sort invoices (not lines) right after $match so the index can be used;
      // _id keeps paging stable
      { $sort: { PurchaseInvoiceDate: 1, PurchaseInvoice: 1, _id: 1 } },
      {
        $project: {
          PurchaseInvoice: 1,
          PurchaseInvoiceDate: 1,
          SalesFlowRef: 1,
          PostStatus: 1,
          Vendor: 1,
          Store: 1,
          Location: 1,
          TotalAmount: 1,
          AdvanceTax: 1,
          Discount: 1,
          GST: 1,
          Type: 1,
          RCNumber: 1,
          InvoiceRef: 1,
          PurchaseData: 1,
        },
      },
      { $unwind: "$PurchaseData" },
    ];
    if (skip) pipeline.push({ $skip: skip });
    if (limit) pipeline.push({ $limit: limit });

    pipeline.push({
      $project: {
        _id: 0,
        invoiceId: "$_id",
        invoice: "$PurchaseInvoice",
        date: "$PurchaseInvoiceDate",
        salesFlowRef: "$SalesFlowRef",
        postStatus: "$PostStatus",
        vendorId: "$Vendor",
        storeId: "$Store",
        locationId: "$Location",
        productId: "$PurchaseData.product",
        totalAmount: "$TotalAmount",
        advanceTax: "$AdvanceTax",
        invoiceDiscount: "$Discount",
        invoiceGST: "$GST",
        type: "$Type",
        rcNumber: "$RCNumber",
        invoiceRef: "$InvoiceRef",
        box: "$PurchaseData.box",
        carton: "$PurchaseData.carton",
        unit: "$PurchaseData.unit",
        totalBox: "$PurchaseData.totalBox",
        gst: "$PurchaseData.Gst",
        discount: "$PurchaseData.discount",
        grossAmount: "$PurchaseData.GrossAmount",
        netAmount: "$PurchaseData.netAmunt",
        inclGstAmnt: "$PurchaseData.inclGstAmnt",
        perBoxAmount: "$PurchaseData.perBoxAmount",
        valueAfterDiscount: "$PurchaseData.ValueAfterDiscout",
        valueWithGst: "$PurchaseData.ValuewithGst",
        netAmountWithAdvanceTax: "$PurchaseData.netAmuntWithAdvnaceTax",
      },
    });

    const lines = await PurchaseInvoice.aggregate(pipeline).option({
      allowDiskUse: true,
    });
    if (lines.length) await attachDimensions(lines);
    return lines;
  }

  /**
   * One row per product id: qty and amount summary for that product.
   * String product ids are converted to ObjectId before the name lookup.
   * When line Discount/Gst are 0, invoice header amounts are spread by gross.
   */
  async findProductSummary(filters) {
    const pipeline = [
      { $match: buildMatch(filters) },
      { $unwind: "$PurchaseData" },
      {
        $group: {
          _id: "$_id",
          headerDiscount: { $first: num("$Discount") },
          headerGST: { $first: num("$GST") },
          headerAdvanceTax: { $first: num("$AdvanceTax") },
          vendorId: { $first: "$Vendor" },
          storeId: { $first: "$Store" },
          locationId: { $first: "$Location" },
          lineDisc: { $sum: num("$PurchaseData.discount") },
          lineGst: { $sum: num("$PurchaseData.Gst") },
          grossTotal: { $sum: num("$PurchaseData.GrossAmount") },
          lines: { $push: "$PurchaseData" },
        },
      },
      {
        $addFields: {
          useHeaderDisc: {
            $and: [{ $eq: ["$lineDisc", 0] }, { $ne: ["$headerDiscount", 0] }],
          },
          useHeaderGst: {
            $and: [{ $eq: ["$lineGst", 0] }, { $ne: ["$headerGST", 0] }],
          },
        },
      },
      { $unwind: "$lines" },
      {
        $addFields: {
          lineGross: num("$lines.GrossAmount"),
          allocatedDisc: {
            $cond: [
              {
                $and: ["$useHeaderDisc", { $gt: ["$grossTotal", 0] }],
              },
              {
                $multiply: [
                  "$headerDiscount",
                  { $divide: [num("$lines.GrossAmount"), "$grossTotal"] },
                ],
              },
              num("$lines.discount"),
            ],
          },
          allocatedGst: {
            $cond: [
              {
                $and: ["$useHeaderGst", { $gt: ["$grossTotal", 0] }],
              },
              {
                $multiply: [
                  "$headerGST",
                  { $divide: [num("$lines.GrossAmount"), "$grossTotal"] },
                ],
              },
              num("$lines.Gst"),
            ],
          },
          allocatedAdvanceTax: {
            $cond: [
              { $gt: ["$grossTotal", 0] },
              {
                $multiply: [
                  "$headerAdvanceTax",
                  { $divide: [num("$lines.GrossAmount"), "$grossTotal"] },
                ],
              },
              0,
            ],
          },
        },
      },
      {
        $group: {
          _id: {
            $convert: {
              input: "$lines.product",
              to: "objectId",
              onError: "$lines.product",
              onNull: null,
            },
          },
          carton: { $sum: num("$lines.carton") },
          box: { $sum: num("$lines.box") },
          unit: { $sum: num("$lines.unit") },
          totalBox: { $sum: num("$lines.totalBox") },
          gst: { $sum: "$allocatedGst" },
          discount: { $sum: "$allocatedDisc" },
          advanceTax: { $sum: "$allocatedAdvanceTax" },
          grossAmount: { $sum: num("$lines.GrossAmount") },
          // Old popup Net = Gross − line Gst − line discount (not header).
          netAmount: {
            $sum: {
              $subtract: [
                {
                  $subtract: [num("$lines.GrossAmount"), num("$lines.Gst")],
                },
                num("$lines.discount"),
              ],
            },
          },
          inclGstAmnt: { $sum: num("$lines.inclGstAmnt") },
          valueAfterDiscount: { $sum: num("$lines.ValueAfterDiscout") },
          valueWithGst: { $sum: num("$lines.ValuewithGst") },
          netAmountWithAdvanceTax: {
            $sum: num("$lines.netAmuntWithAdvnaceTax"),
          },
          invoices: { $addToSet: "$_id" },
          vendorId: { $first: "$vendorId" },
          storeId: { $first: "$storeId" },
          locationId: { $first: "$locationId" },
        },
      },
      {
        $project: {
          _id: 0,
          productId: "$_id",
          vendorId: 1,
          storeId: 1,
          locationId: 1,
          carton: { $round: ["$carton", 2] },
          box: { $round: ["$box", 2] },
          unit: { $round: ["$unit", 2] },
          totalBox: { $round: ["$totalBox", 2] },
          gst: { $round: ["$gst", 2] },
          discount: { $round: ["$discount", 2] },
          advanceTax: { $round: ["$advanceTax", 2] },
          grossAmount: { $round: ["$grossAmount", 2] },
          netAmount: { $round: ["$netAmount", 2] },
          inclGstAmnt: { $round: ["$inclGstAmnt", 2] },
          valueAfterDiscount: { $round: ["$valueAfterDiscount", 2] },
          valueWithGst: { $round: ["$valueWithGst", 2] },
          netAmountWithAdvanceTax: { $round: ["$netAmountWithAdvanceTax", 2] },
          transactions: { $size: "$invoices" },
        },
      },
      { $sort: { productId: 1 } },
    ];

    const rows = await PurchaseInvoice.aggregate(pipeline).option({
      allowDiskUse: true,
    });
    if (rows.length) await attachDimensions(rows);
    return rows;
  }

  /** Totals for the whole filter, computed inside MongoDB (no rows loaded into Node). */
  async getPurchaseTotals(filters) {
    const pipeline = [
      { $match: buildMatch(filters) },
      { $unwind: "$PurchaseData" },
    ];
    pipeline.push(
      // per invoice first, so invoices can be counted without a huge $addToSet.
      // Also keep header Discount/GST — some departments only fill those.
      {
        $group: {
          _id: "$_id",
          lineCount: { $sum: 1 },
          headerDiscount: { $first: num("$Discount") },
          headerGST: { $first: num("$GST") },
          ...perInvoiceSums,
        },
      },
      {
        $addFields: {
          // Old popup Net = Gross − line Gst − line discount (before header
          // GST/Discount are substituted into the display columns).
          netAmount: {
            $subtract: [
              { $subtract: ["$grossAmount", "$gst"] },
              "$discount",
            ],
          },
          gst: {
            $cond: [{ $gt: ["$gst", 0] }, "$gst", "$headerGST"],
          },
          discount: {
            $cond: [{ $gt: ["$discount", 0] }, "$discount", "$headerDiscount"],
          },
        },
      },
      {
        $group: {
          _id: null,
          invoiceCount: { $sum: 1 },
          lineCount: { $sum: "$lineCount" },
          ...rollUpSums,
        },
      },
      { $project: { _id: 0, invoiceCount: 1, lineCount: 1, ...roundedSums } },
    );

    const [totals] = await PurchaseInvoice.aggregate(pipeline).option({
      allowDiskUse: true,
    });

    return totals ?? { invoiceCount: 0, lineCount: 0 };
  }
}

