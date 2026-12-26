import mongoose from "mongoose";
import {
  orderBookerAchievementMastercodePrefix,
} from "../../../../constants/OrderBookerAchievement.constants.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { OrderDc } from "../../../distributor/deliveryChallan/deliveryChallan.model.js";
import { DistributorSaleOrder } from "../../../distributor/saleOrder/saleOrder.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { DistributorZsm } from "../../../setups/distributorSetups/distributorZsm/distributorZsm.model.js";
import { Region } from "../../../setups/distributorSetups/region/region.model.js";
import { Zone } from "../../../setups/distributorSetups/zone/zone.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../../../transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const text = (value) => String(value ?? "").trim();

const numExpr = (field) => voucherAmountExpr(field);

const targets = () => mongoose.connection.db.collection("targets");

/** Legacy TargetControllar month → first/last day strings. */
export const periodFromMonth = (month) => {
  const [yearText, monthText] = String(month).split("-");
  const year = Number(yearText);
  const monthIndex = Number(monthText);
  const startDate = `${month}-01`;
  const lastDay = new Date(year, monthIndex, 0).getDate();
  const endDate = `${month}-${String(lastDay).padStart(2, "0")}`;
  return { startDate, endDate };
};

let indexesReady = false;

export class OrderBookerAchievementRepository {
  async ensureIndexes() {
    if (indexesReady) return;
    try {
      await Promise.all([
        targets().createIndex({ Month: 1, OrderBooker: 1 }),
        OrderDc.collection.createIndex({ DCDate: 1, Distrbutor: 1 }),
        DistributorSaleOrder.collection.createIndex({
          OrderDate: 1,
          Distrbutor: 1,
        }),
      ]);
    } catch {
      // Index create may race.
    }
    indexesReady = true;
  }

  async findTargets(month, orderBookerIds = []) {
    const filter = { Month: month };
    if (orderBookerIds.length) {
      const ids = orderBookerIds.map(String).filter(Boolean);
      // Targets may store OrderBooker as string (JS-ERP) or ObjectId.
      filter.OrderBooker = { $in: [...oidList(ids), ...ids] };
    }
    return targets()
      .find(filter, {
        projection: { Code: 1, Month: 1, OrderBooker: 1, TargetData: 1 },
      })
      .toArray();
  }

  async findProducts(productIds = []) {
    const filter = {
      softDelete: { $ne: true },
      mastercode: {
        $regex: `^${orderBookerAchievementMastercodePrefix}`,
      },
    };
    if (productIds.length) {
      filter._id = { $in: oidList(productIds) };
    }
    return Sku.collection
      .find(filter, {
        projection: {
          code: 1,
          ProductName: 1,
          mastercode: 1,
          BoxinCarton: 1,
        },
      })
      .toArray();
  }

  async findDistributors() {
    return Distributor.collection
      .find(
        { softDelete: { $ne: true } },
        { projection: { OrderBooker: 1, DistrbutorName: 1 } },
      )
      .toArray();
  }

  async findOrderBookers(orderBookerIds = []) {
    const filter = { softDelete: { $ne: true } };
    if (orderBookerIds.length) {
      filter._id = { $in: oidList(orderBookerIds) };
    }
    return DistributorOrderBooker.collection
      .find(filter, {
        projection: { OrderBookerName: 1, ZSM: 1 },
      })
      .toArray();
  }

  async loadGeoMaps(bookers = []) {
    const zsmIds = new Set();
    for (const booker of bookers) {
      const zsmId = text(booker.ZSM);
      if (zsmId) zsmIds.add(zsmId);
    }
    const zsms = zsmIds.size
      ? await DistributorZsm.collection
          .find(
            { _id: { $in: oidList([...zsmIds]) } },
            { projection: { ZsmName: 1, Zone: 1 } },
          )
          .toArray()
      : [];

    const zoneIds = new Set();
    for (const zsm of zsms) {
      const zoneId = text(zsm.Zone);
      if (zoneId) zoneIds.add(zoneId);
    }
    const zones = zoneIds.size
      ? await Zone.collection
          .find(
            { _id: { $in: oidList([...zoneIds]) } },
            { projection: { ZoneName: 1, Region: 1 } },
          )
          .toArray()
      : [];

    const regionIds = new Set();
    for (const zone of zones) {
      const regionId = text(zone.Region);
      if (regionId) regionIds.add(regionId);
    }
    const regions = regionIds.size
      ? await Region.collection
          .find(
            { _id: { $in: oidList([...regionIds]) } },
            { projection: { RegionName: 1 } },
          )
          .toArray()
      : [];

    const toMap = (docs) => new Map(docs.map((doc) => [String(doc._id), doc]));
    return {
      zsmById: toMap(zsms),
      zoneById: toMap(zones),
      regionById: toMap(regions),
    };
  }

  async findOrderLines(startDate, endDate) {
    return DistributorSaleOrder.collection
      .aggregate(
        [
          { $match: { OrderDate: { $gte: startDate, $lte: endDate } } },
          { $unwind: "$OrderData" },
          {
            $project: {
              _id: 0,
              Client: "$Distrbutor",
              Product: "$OrderData.product",
              carton: numExpr("$OrderData.totalBox"),
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();
  }

  async findDcLines(startDate, endDate) {
    return OrderDc.collection
      .aggregate(
        [
          { $match: { DCDate: { $gte: startDate, $lte: endDate } } },
          { $unwind: "$DCData" },
          {
            $project: {
              _id: 0,
              Client: "$Distrbutor",
              Product: "$DCData.product",
              carton: numExpr("$DCData.DeliveredBox"),
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();
  }

  /**
   * Lean SalesDumpData lines for one store + date range.
   * Projects Client, Product, carton (boxes), ProductAmount only.
   */
  async findSalesLines({ startDate, endDate, storeId, productIds = [] }) {
    const storeValues = oidList(Array.isArray(storeId) ? storeId : [storeId]);
    const productValues = productIds.length ? oidList(productIds) : null;
    const productMatch = productValues
      ? { Product: { $in: productValues } }
      : { Product: { $exists: true, $nin: [null, ""] } };

    const saleBranch = [
      {
        $match: {
          PostStatus: true,
          SalesInvoiceDate: { $gte: startDate, $lte: endDate },
          Store: { $in: storeValues },
          ...(productValues
            ? { "SalesData.product": { $in: productValues } }
            : {}),
        },
      },
      { $unwind: "$SalesData" },
      {
        $project: {
          _id: 0,
          Client: "$Client",
          Product: "$SalesData.product",
          carton: numExpr("$SalesData.totalBox"),
          ProductAmount: numExpr("$SalesData.netAmunt"),
        },
      },
      { $match: productMatch },
    ];

    const distributorBranch = [
      {
        $match: {
          InvoiceDate: { $gte: startDate, $lte: endDate },
          Store: { $in: storeValues },
          ...(productValues
            ? { "InvoiceData.product": { $in: productValues } }
            : {}),
        },
      },
      { $unwind: "$InvoiceData" },
      {
        $project: {
          _id: 0,
          Client: "$Distrbutor",
          Product: "$InvoiceData.product",
          carton: numExpr("$InvoiceData.DeliveredBox"),
          // Legacy SalesDumpData: distributor lines use netAmount (netAmunt is often "NaN").
          ProductAmount: numExpr("$InvoiceData.netAmount"),
        },
      },
      { $match: productMatch },
    ];

    const returnBranch = [
      {
        $match: {
          PostStatus: true,
          SalesInvoiceReturnDate: { $gte: startDate, $lte: endDate },
          Store: { $in: storeValues },
          ...(productValues
            ? { "SalesReturnData.product": { $in: productValues } }
            : {}),
        },
      },
      { $unwind: "$SalesReturnData" },
      {
        $project: {
          _id: 0,
          Client: "$Client",
          Product: "$SalesReturnData.product",
          carton: { $subtract: [0, numExpr("$SalesReturnData.totalBox")] },
          ProductAmount: {
            $subtract: [0, numExpr("$SalesReturnData.netAmunt")],
          },
        },
      },
      { $match: productMatch },
    ];

    return SalesInvoice.collection
      .aggregate(
        [
          ...saleBranch,
          {
            $unionWith: {
              coll: DistrbutorInvoice.collection.collectionName,
              pipeline: distributorBranch,
            },
          },
          {
            $unionWith: {
              coll: SalesInvoiceReturn.collection.collectionName,
              pipeline: returnBranch,
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();
  }
}
