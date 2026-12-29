import { salesDumpType } from "../../../../constants/SalesDump.constants.js";
import UserModel from "../../../../model/user.model.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { OrderDc } from "../../../distributor/deliveryChallan/deliveryChallan.model.js";
import { DistributorSaleOrder } from "../../../distributor/saleOrder/saleOrder.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../../../transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const text = (value) => String(value ?? "").trim();

/** Missing, null, blank, non-numeric and NaN all count as 0 (one NaN would poison a whole $sum). */
export const num = (field) => ({
  $let: {
    vars: {
      value: voucherAmountExpr(field),
    },
    // Mongo (unlike JS) treats NaN as equal to NaN in $eq.
    in: { $cond: [{ $eq: ["$$value", { $literal: NaN }] }, 0, "$$value"] },
  },
});

/** Returns are stored positive; the report shows them negative. 0 − x never yields -0. */
const negative = (field) => ({ $subtract: [0, num(field)] });

const zero = { $literal: 0 };

/** Extra scheme fields of the "with cost" report. Returns carry none. */
const costFields = {
  sale: (line) => ({
    ClaimableSpecialTO: num(`${line}.ClaimableSpecialTO`),
    UnClaimableSpecialTO: num(`${line}.UnClaimableSpecialTO`),
  }),
  distributor: (line) => ({
    ClaimableSpecialTO: num(`${line}.ClaimableSpecialTO`),
    UnClaimableSpecialTO: num(`${line}.UnClaimableSpecialTO`),
  }),
  returned: () => ({
    ClaimableSpecialTO: zero,
    UnClaimableSpecialTO: zero,
  }),
};

/** Fields every branch projects, in the order the legacy report used. */
const shape = ({
  type,
  prefix,
  fields,
}) => ({
  _id: 0,
  SaleType: { $literal: type },
  Product: `${prefix}.product`,
  ...fields,
});

const saleFields = (line) => ({
  Store: "$Store",
  Location: "$Location",
  SalesInvoice: "$SalesInvoice",
  SalesInvoiceDate: "$SalesInvoiceDate",
  SalesFlowRef: "$SalesFlowRef",
  OrderBooker: "$OrderBooker",
  Client: "$Client",
  DCNumber: { $literal: null },
  carton: num(`${line}.totalBox`),
  totalBox1: zero,
  box: zero,
  Gst: num(`${line}.Gst`),
  GrossAmount: num(`${line}.TotalValueExclGst`),
  ProductAmount: num(`${line}.netAmunt`),
  Advancetax: num(`${line}.AdvanceTax`),
  diBspass: num(`${line}.diBspass`),
  RToffer: num(`${line}.RToffer`),
  WToffer: num(`${line}.WToffer`),
  RpDrive: num(`${line}.RpDrive`),
  WHOLESALEDEAL: num(`${line}.WHOLESALEDEAL`),
  RTWholeSale: num(`${line}.RTWholeSale`),
  SubDisTPromotion: num(`${line}.SubDisTPromotion`),
  TradeOffer: num(`${line}.TradeOffer`),
  HOTZONEDRIVE: num(`${line}.HOTZONEDRIVE`),
  SPECIALDISCOUNT: num(`${line}.SPECIALDISCOUNT`),
  SpecialTO: num(`${line}.SpecialTO`),
  TTS: num(`${line}.TTS`),
  discount: zero,
  FreeBox: zero,
  Rate: zero,
});

const distributorFields = (line) => ({
  Store: "$Store",
  Location: { $literal: null },
  SalesInvoice: "$DitributorInvoiceCode",
  SalesInvoiceDate: "$InvoiceDate",
  SalesFlowRef: { $literal: null },
  OrderBooker: { $literal: null },
  Client: "$Distrbutor",
  DCNumber: "$DcNumber",
  carton: num(`${line}.DeliveredBox`),
  totalBox1: num(`${line}.totalBox`),
  box: num(`${line}.BOX`),
  Gst: num(`${line}.Gst`),
  GrossAmount: num(`${line}.Amount`),
  ProductAmount: num(`${line}.netAmount`),
  Advancetax: zero,
  diBspass: zero,
  RToffer: zero,
  WToffer: zero,
  RpDrive: zero,
  WHOLESALEDEAL: zero,
  RTWholeSale: zero,
  SubDisTPromotion: zero,
  TradeOffer: zero,
  HOTZONEDRIVE: zero,
  SPECIALDISCOUNT: num(`${line}.specialdiscount`),
  SpecialTO: num(`${line}.SpecialTO`),
  TTS: zero,
  discount: num(`${line}.discount`),
  FreeBox: num(`${line}.FreeBox`),
  Rate: num(`${line}.Rate`),
});

const returnFields = (line) => ({
  Store: "$Store",
  Location: "$Location",
  SalesInvoice: "$SalesReturnNumber",
  SalesInvoiceDate: "$SalesInvoiceReturnDate",
  SalesFlowRef: "$SalesFlowRef",
  OrderBooker: "$OrderBooker",
  Client: "$Client",
  DCNumber: { $literal: null },
  carton: negative(`${line}.totalBox`),
  totalBox1: zero,
  box: zero,
  Gst: negative(`${line}.Gst`),
  GrossAmount: negative(`${line}.TotalValueExclGst`),
  ProductAmount: negative(`${line}.netAmunt`),
  Advancetax: negative(`${line}.AdvanceTax`),
  diBspass: negative(`${line}.diBspass`),
  RToffer: negative(`${line}.RToffer`),
  WToffer: negative(`${line}.WToffer`),
  RpDrive: negative(`${line}.RpDrive`),
  WHOLESALEDEAL: negative(`${line}.WHOLESALEDEAL`),
  RTWholeSale: negative(`${line}.RTWholeSale`),
  SubDisTPromotion: negative(`${line}.SubDisTPromotion`),
  TradeOffer: negative(`${line}.TradeOffer`),
  HOTZONEDRIVE: negative(`${line}.HOTZONEDRIVE`),
  SPECIALDISCOUNT: negative(`${line}.SPECIALDISCOUNT`),
  SpecialTO: zero,
  TTS: negative(`${line}.TTS`),
  discount: zero,
  FreeBox: zero,
  Rate: zero,
});

/** Totals: every amount summed, trade offer falls back to discount line by line. */
const tradeOfferExpr = {
  $cond: [{ $ne: ["$TradeOffer", 0] }, "$TradeOffer", "$discount"],
};

const freeBoxValueExpr = { $multiply: ["$FreeBox", "$Rate"] };

/** New returns keep lines in SalesData; older documents used SalesReturnData. */
const returnLinesExpr = {
  $let: {
    vars: {
      modern: {
        $cond: [{ $isArray: "$SalesData" }, "$SalesData", []],
      },
      legacy: {
        $cond: [{ $isArray: "$SalesReturnData" }, "$SalesReturnData", []],
      },
    },
    in: {
      $cond: [{ $gt: [{ $size: "$$modern" }, 0] }, "$$modern", "$$legacy"],
    },
  },
};

const totalsGroup = {
  _id: null,
  salesBox: { $sum: "$carton" },
  totalBox: { $sum: "$totalBox1" },
  box: { $sum: "$box" },
  freeBox: { $sum: "$FreeBox" },
  freeBoxValue: { $sum: freeBoxValueExpr },
  grossAmount: { $sum: "$GrossAmount" },
  gst: { $sum: "$Gst" },
  advanceTax: { $sum: "$Advancetax" },
  diBspass: { $sum: "$diBspass" },
  rtOffer: { $sum: "$RToffer" },
  wtOffer: { $sum: "$WToffer" },
  rpDrive: { $sum: "$RpDrive" },
  wholesaleDeal: { $sum: "$WHOLESALEDEAL" },
  rtWholesale: { $sum: "$RTWholeSale" },
  subDisTPromotion: { $sum: "$SubDisTPromotion" },
  tradeOffer: { $sum: tradeOfferExpr },
  hotzoneDrive: { $sum: "$HOTZONEDRIVE" },
  scheme: { $sum: "$SpecialTO" },
  specialDiscount: { $sum: "$SPECIALDISCOUNT" },
  tts: { $sum: "$TTS" },
};

/** "With cost" adds the scheme sums; cost and marketing come from the per product+store groups. */
const costTotalsGroup = {
  claimedScheme: { $sum: "$ClaimableSpecialTO" },
  unclaimedScheme: { $sum: "$UnClaimableSpecialTO" },
};

export class SalesDumpRepository {
  /**
   * Branch = invoice header match → one document per line → common line shape
   * → line filters. Headers are filtered first so the indexes do the work.
   */
  branch({ type, lines, build, header, filters, tail, linesExpr = null }) {
    const clientClause = filters.clientField && filters.clientValues
      ? { [filters.clientField]: { $in: filters.clientValues } }
      : {};
    const productClause =
      filters.productPrefilter && !linesExpr
        ? { [`${lines}.product`]: { $in: filters.productValues } }
        : {};
    const stages = [
      { $match: { ...header, ...clientClause, ...productClause } },
    ];
    if (linesExpr) {
      stages.push({ $addFields: { [lines]: linesExpr } });
      if (filters.productPrefilter) {
        stages.push({
          $match: { [`${lines}.product`]: { $in: filters.productValues } },
        });
      }
    }
    stages.push(
      { $unwind: `$${lines}` },
      { $project: shape({ type, prefix: `$${lines}`, fields: build(`$${lines}`) }) },
      ...tail,
    );
    return stages;
  }

  /** The three line sources chained with $unionWith: sales, distributor, returns. */
  linePipeline(spec) {
    const { startDate, endDate, storeValues, clientValues, productValues } =
      spec;
    const store = storeValues.length ? { Store: { $in: storeValues } } : {};
    const productPrefilter = spec.productFilterActive;

    const lineMatch = [{ $match: this.lineFilter(spec) }];

    const sale = this.branch({
      type: salesDumpType.sale,
      lines: "SalesData",
      build: (line) => ({
        ...saleFields(line),
        ...(spec.withCost ? costFields.sale(line) : {}),
      }),
      header: {
        PostStatus: true,
        SalesInvoiceDate: { $gte: startDate, $lte: endDate },
        ...store,
      },
      filters: {
        clientField: "Client",
        clientValues,
        productPrefilter,
        productValues,
      },
      tail: lineMatch,
    });

    // Legacy rule: distributor invoices are NOT filtered by PostStatus.
    const distributor = this.branch({
      type: salesDumpType.distributor,
      lines: "InvoiceData",
      build: (line) => ({
        ...distributorFields(line),
        ...(spec.withCost ? costFields.distributor(line) : {}),
      }),
      header: { InvoiceDate: { $gte: startDate, $lte: endDate }, ...store },
      filters: {
        clientField: "Distrbutor",
        clientValues,
        productPrefilter,
        productValues,
      },
      tail: lineMatch,
    });

    const returned = this.branch({
      type: salesDumpType.returned,
      lines: "ReturnLines",
      linesExpr: returnLinesExpr,
      build: (line) => ({
        ...returnFields(line),
        ...(spec.withCost ? costFields.returned(line) : {}),
      }),
      header: {
        PostStatus: true,
        SalesInvoiceReturnDate: { $gte: startDate, $lte: endDate },
        ...store,
      },
      filters: {
        clientField: "Client",
        clientValues,
        productPrefilter,
        productValues,
      },
      tail: lineMatch,
    });

    return [
      ...sale,
      {
        $unionWith: {
          coll: DistrbutorInvoice.collection.collectionName,
          pipeline: distributor,
        },
      },
      {
        $unionWith: {
          coll: SalesInvoiceReturn.collection.collectionName,
          pipeline: returned,
        },
      },
      // Returns are unioned last; sort so they appear with the same dates as sales.
      { $sort: { SalesInvoiceDate: 1, SalesInvoice: 1, SaleType: 1 } },
    ];
  }

  /** Line level: the product must exist (and pass the product filters), then the search text. */
  lineFilter({ productValues, search }) {
    const clauses = [{ Product: { $in: productValues } }];
    if (search) {
      const or = [
        { SalesInvoice: { $regex: search.pattern, $options: "i" } },
        { SaleType: { $regex: search.pattern, $options: "i" } },
      ];
      if (search.productValues.length) {
        or.push({ Product: { $in: search.productValues } });
      }
      if (search.clientValues.length) {
        or.push({ Client: { $in: search.clientValues } });
      }
      clauses.push({ $or: or });
    }
    return clauses.length === 1 ? clauses[0] : { $and: clauses };
  }

  aggregate(pipeline) {
    return SalesInvoice.collection.aggregate(pipeline, { allowDiskUse: true });
  }

  /** One page of lines; with `withTotals` also the count and sums over the whole set. */
  async queryPage(spec, { skip, limit, withTotals }) {
    const lines = this.linePipeline(spec);
    const page = [{ $skip: skip }, { $limit: limit }];

    if (!withTotals) {
      const rows = await this.aggregate([...lines, ...page]).toArray();
      return { rows, total: null, totals: null, byProduct: null };
    }

    const [facet] = await this.aggregate([
      ...lines,
      {
        $facet: {
          rows: page,
          total: [{ $count: "n" }],
          totals: [{ $group: spec.withCost ? { ...totalsGroup, ...costTotalsGroup } : totalsGroup }],
          // Per product (and store, for cost): quantities are linear, so the
          // totals of KG / carton / unit / cost are exact without a second scan.
          byProduct: [
            {
              $group: {
                _id: spec.withCost
                  ? { p: "$Product", s: "$Store" }
                  : "$Product",
                carton: { $sum: "$carton" },
                gross: { $sum: "$GrossAmount" },
              },
            },
          ],
        },
      },
    ]).toArray();

    return {
      rows: facet?.rows || [],
      total: facet?.total?.[0]?.n || 0,
      totals: facet?.totals?.[0] || null,
      byProduct: facet?.byProduct || [],
    };
  }

  /** Every line, in legacy order, read in batches. */
  cursor(spec, batchSize) {
    return this.aggregate(this.linePipeline(spec)).batchSize(batchSize);
  }

  /** DC number → { orderNumber, orderDate } for the delivery challans on a page. */
  async findOrdersByDc(dcNumbers) {
    const codes = [...new Set(dcNumbers.map(text).filter(Boolean))];
    if (!codes.length) return new Map();

    const challans = await OrderDc.collection
      .find({ DCCode: { $in: codes } }, { projection: { DCCode: 1, "DCData.Order": 1 } })
      .toArray();
    const orderByDc = new Map();
    for (const challan of challans) {
      orderByDc.set(text(challan.DCCode), text(challan.DCData?.[0]?.Order));
    }

    const orderCodes = [...new Set([...orderByDc.values()].filter(Boolean))];
    const orders = orderCodes.length
      ? await DistributorSaleOrder.collection
          .find(
            { OrderCode: { $in: orderCodes } },
            { projection: { OrderCode: 1, OrderDate: 1 } },
          )
          .toArray()
      : [];
    const dateByOrder = new Map(
      orders.map((order) => [text(order.OrderCode), text(order.OrderDate)]),
    );

    const result = new Map();
    for (const [dc, orderNumber] of orderByDc) {
      if (!orderNumber) continue;
      result.set(dc, {
        orderNumber,
        orderDate: dateByOrder.get(orderNumber) || "",
      });
    }
    return result;
  }

  /** Legacy user flags that narrow what the report may show. */
  async findUserRules(userId) {
    const value = oidList([userId]).find((item) => typeof item !== "string");
    if (!value) return { isDistributor: false, onlyDist: false, city: "", stores: [] };
    const user = await UserModel.collection.findOne(
      { _id: value },
      { projection: { isDistributor: 1, OnlyDist: 1, City: 1, Store: 1 } },
    );
    return {
      isDistributor:
        user?.isDistributor === true ||
        text(user?.isDistributor).toLowerCase() === "true",
      onlyDist: user?.OnlyDist === true || text(user?.OnlyDist) === "true",
      city: text(user?.City),
      stores: (Array.isArray(user?.Store) ? user.Store : [])
        .map(text)
        .filter(Boolean),
    };
  }

}
