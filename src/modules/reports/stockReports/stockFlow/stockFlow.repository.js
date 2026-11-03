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
import { notDeleted } from "../../../../utils/notDeleted.js";
import { objectIdIn, toObjectId } from "../../../../utils/objectId.js";
import {
  siteFilter,
  sumAdjByProduct,
  sumByProduct,
} from "../../../../utils/stockFlow.js";

const posted = { PostStatus: true };
/** Old stock-flow default: Post (truthy). */
const postedOrTruthy = {
  PostStatus: { $nin: [false, "false", "False", "FALSE"] },
};
/** Old StockFlowReportControllar DC post filter. */
const dcNotFalse = {
  PostStatus: { $ne: "False" },
};
/** Old UI default damage=Fresh → header Condition !== "Damage". */
const salesReturnFresh = { Condition: { $ne: "Damage" } };

/** Inclusive YYYY-MM-DD range on a date field. */
const dateRange = (dateField, from, to) => {
  if (!from || !to || from > to) return null;
  return { [dateField]: { $gte: from, $lte: to } };
};

export const StockFlowRepository = {
  findLocationById: (id) => {
    const objectId = toObjectId(id);
    if (!objectId) return Promise.resolve(null);
    return Location.findById(objectId).lean();
  },

  findStoreById: (id) => {
    const objectId = toObjectId(id);
    if (!objectId) return Promise.resolve(null);
    return Store.findById(objectId).lean();
  },

  findStoresByIds: (ids) => {
    const idFilter = objectIdIn(ids);
    if (!idFilter) return Promise.resolve([]);
    return Store.find({ _id: idFilter }).lean();
  },

  findOpeningInventoryForDate: async (day) => {
    const docs = await OpeningInventory.find({
      DateStart: mongoose.trusted({ $lte: day }),
      DateEnd: mongoose.trusted({ $gte: day }),
      ...notDeleted,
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
   * One date-bucket load — matches old StockFlowReportControllar pre/open/period.
   * `bucket`: "pre" | "open" | "period" (replacement / transfer-in status rules differ for pre).
   */
  loadRangeAggregates: async (location, stores, from, to, bucket = "period") => {
    if (!from || !to || from > to) {
      return {
        purchase: [],
        rc: [],
        sale: [],
        dc: [],
        salesReturn: [],
        purchaseReturn: [],
        transferIn: [],
        transferOut: [],
        replacement: [],
        adj: [],
      };
    }

    const site = siteFilter(location, stores);
    const siteIn = siteFilter(location, stores, "LocationTo", "StoreTo");
    const siteOut = siteFilter(location, stores, "LocationFrom", "StoreFrom");
    if (!site) {
      return {
        purchase: [],
        rc: [],
        sale: [],
        dc: [],
        salesReturn: [],
        purchaseReturn: [],
        transferIn: [],
        transferOut: [],
        replacement: [],
        adj: [],
      };
    }

    const range = (dateField, siteOverride = site, extra = {}) => ({
      ...siteOverride,
      ...extra,
      ...dateRange(dateField, from, to),
    });

    // Old: transfer-in pre uses PostStatus === "Received"; open/period use not-false.
    const transferInStatus =
      bucket === "pre"
        ? { PostStatus: "Received" }
        : {
            PostStatus: {
              $nin: [false, "false", "False", "FALSE"],
            },
          };

    // Old: replacement pre uses totalBoxesTo; open/period use totalBoxesFrom.
    const replacementQty =
      bucket === "pre" ? "totalBoxesTo" : "totalBoxesFrom";

    const [
      purchase,
      rc,
      sale,
      dc,
      salesReturn,
      purchaseReturn,
      transferIn,
      transferOut,
      replacement,
      adj,
    ] = await Promise.all([
      // Old purchase: no PostStatus filter
      sumByProduct(PurchaseInvoice, {
        match: range("PurchaseInvoiceDate"),
        arr: "PurchaseData",
        qtyField: "totalBox",
      }),
      sumByProduct(Rc, {
        match: range("RcDate", site, {
          PostStatus: { $in: [true, "true", "True"] },
        }),
        arr: "RcData",
        qtyField: "totalBox",
      }),
      sumByProduct(SalesInvoice, {
        match: range("SalesInvoiceDate", site, posted),
        arr: "SalesData",
        qtyField: "totalBox",
      }),
      sumByProduct(OrderDc, {
        match: range("DCDate", site, dcNotFalse),
        arr: "DCData",
        qtyField: "DeliveredBox",
      }),
      sumByProduct(SalesInvoiceReturn, {
        match: range("SalesInvoiceReturnDate", site, {
          ...postedOrTruthy,
          ...salesReturnFresh,
        }),
        arr: "SalesReturnData",
        arrAlt: "SalesData",
        qtyField: "totalBox",
        // Old salesReturnBoxExpr: totalBox else box
        qtyMode: "totalBoxElseBox",
      }),
      sumByProduct(PurchaseReturn, {
        match: range("PurchaseReturnDate", site, {
          PostStatus: { $in: [true, "true", "True"] },
        }),
        arr: "PurchaseReturnData",
        qtyField: "totalBox",
        lineMatch: { Condition: { $regex: /^fresh$/i } },
        // Old purchaseReturnBoxExpr: totalBox else box
        qtyMode: "totalBoxElseBox",
      }),
      sumByProduct(InventoryTransferIn, {
        match: range("TransferInDate", siteIn, transferInStatus),
        arr: "TransferData",
        qtyField: "totalBox",
      }),
      sumByProduct(InventoryTransferOut, {
        match: range("TransferOutDate", siteOut, postedOrTruthy),
        arr: "TransferData",
        qtyField: "totalBox",
      }),
      sumByProduct(StockReplacement, {
        match: range("ReplacementDate", site, posted),
        arr: "ReplacementData",
        qtyField: replacementQty,
      }),
      sumAdjByProduct(
        StockAdjustment,
        range("AdjustmentDate", site, posted),
      ),
    ]);

    return {
      purchase,
      rc,
      sale,
      dc,
      salesReturn,
      purchaseReturn,
      transferIn,
      transferOut,
      replacement,
      adj,
    };
  },
};
