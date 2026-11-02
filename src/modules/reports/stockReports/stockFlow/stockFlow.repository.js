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
  periodFilter,
  siteFilter,
  sumAdjByProduct,
  sumByProduct,
} from "../../../../utils/stockFlow.js";

const posted = { PostStatus: true };
const dcNotFalse = {
  PostStatus: { $nin: [false, "false", "False", "FALSE"] },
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
   * Compact before/current aggregates for one report window
   * (dateFrom is the split point; openingFrom bounds BEFORE).
   */
  loadAggregates: async (location, store, dateFrom, dateTo, openingFrom) => {
    const site = siteFilter(location, store);
    const siteIn = siteFilter(location, store, "LocationTo", "StoreTo");
    const siteOut = siteFilter(location, store, "LocationFrom", "StoreFrom");

    const match = (dateField, before, extra = {}, siteOverride = site) => {
      if (!siteOverride) return null;
      return {
        ...siteOverride,
        ...extra,
        ...periodFilter(dateField, dateFrom, dateTo, before, openingFrom),
      };
    };

    const [
      purchaseBefore,
      purchaseCurrent,
      rcBefore,
      rcCurrent,
      saleBefore,
      saleCurrent,
      dcBefore,
      dcCurrent,
      returnBefore,
      returnCurrent,
      purchaseReturnBefore,
      purchaseReturnCurrent,
      transferInBefore,
      transferInCurrent,
      transferOutBefore,
      transferOutCurrent,
      replacementBefore,
      replacementCurrent,
      adjBefore,
      adjCurrent,
    ] = await Promise.all([
      sumByProduct(PurchaseInvoice, {
        match: match("PurchaseInvoiceDate", true),
        arr: "PurchaseData",
        qtyField: "totalBox",
      }),
      sumByProduct(PurchaseInvoice, {
        match: match("PurchaseInvoiceDate", false),
        arr: "PurchaseData",
        qtyField: "totalBox",
      }),
      sumByProduct(Rc, {
        match: match("RcDate", true, {
          PostStatus: { $in: [true, "true", "True"] },
        }),
        arr: "RcData",
        qtyField: "totalBox",
      }),
      sumByProduct(Rc, {
        match: match("RcDate", false, {
          PostStatus: { $in: [true, "true", "True"] },
        }),
        arr: "RcData",
        qtyField: "totalBox",
      }),
      sumByProduct(SalesInvoice, {
        match: match("SalesInvoiceDate", true, posted),
        arr: "SalesData",
        qtyField: "totalBox",
      }),
      sumByProduct(SalesInvoice, {
        match: match("SalesInvoiceDate", false, posted),
        arr: "SalesData",
        qtyField: "totalBox",
      }),
      sumByProduct(OrderDc, {
        match: match("DCDate", true, dcNotFalse),
        arr: "DCData",
        qtyField: "DeliveredBox",
      }),
      sumByProduct(OrderDc, {
        match: match("DCDate", false, dcNotFalse),
        arr: "DCData",
        qtyField: "DeliveredBox",
      }),
      sumByProduct(SalesInvoiceReturn, {
        // Only posted sales returns (same rule as sales invoice / purchase return).
        match: match("SalesInvoiceReturnDate", true, posted),
        // New writes → SalesData; legacy DB docs only have SalesReturnData.
        arr: "SalesData",
        arrAlt: "SalesReturnData",
        qtyField: "totalBox",
      }),
      sumByProduct(SalesInvoiceReturn, {
        match: match("SalesInvoiceReturnDate", false, posted),
        arr: "SalesData",
        arrAlt: "SalesReturnData",
        qtyField: "totalBox",
      }),
      sumByProduct(PurchaseReturn, {
        // Only posted purchase returns.
        match: match("PurchaseReturnDate", true, posted),
        arr: "PurchaseReturnData",
        qtyField: "totalBox",
        // Stock flow counts only Fresh purchase-return lines (not Damage).
        lineMatch: { Condition: { $regex: /^fresh$/i } },
      }),
      sumByProduct(PurchaseReturn, {
        match: match("PurchaseReturnDate", false, posted),
        arr: "PurchaseReturnData",
        qtyField: "totalBox",
        lineMatch: { Condition: { $regex: /^fresh$/i } },
      }),
      sumByProduct(InventoryTransferIn, {
        match: match(
          "TransferInDate",
          true,
          { PostStatus: { $ne: false } },
          siteIn,
        ),
        arr: "TransferData",
        qtyField: "totalBox",
      }),
      sumByProduct(InventoryTransferIn, {
        match: match(
          "TransferInDate",
          false,
          { PostStatus: { $ne: false } },
          siteIn,
        ),
        arr: "TransferData",
        qtyField: "totalBox",
      }),
      sumByProduct(InventoryTransferOut, {
        match: match(
          "TransferOutDate",
          true,
          { PostStatus: { $ne: false } },
          siteOut,
        ),
        arr: "TransferData",
        qtyField: "totalBox",
      }),
      sumByProduct(InventoryTransferOut, {
        match: match(
          "TransferOutDate",
          false,
          { PostStatus: { $ne: false } },
          siteOut,
        ),
        arr: "TransferData",
        qtyField: "totalBox",
      }),
      sumByProduct(StockReplacement, {
        match: match("ReplacementDate", true, posted),
        arr: "ReplacementData",
        qtyField: "totalBoxesTo",
      }),
      sumByProduct(StockReplacement, {
        match: match("ReplacementDate", false, posted),
        arr: "ReplacementData",
        qtyField: "totalBoxesFrom",
      }),
      sumAdjByProduct(StockAdjustment, match("AdjustmentDate", true, posted)),
      sumAdjByProduct(StockAdjustment, match("AdjustmentDate", false, posted)),
    ]);

    return {
      purchaseBefore,
      purchaseCurrent,
      rcBefore,
      rcCurrent,
      saleBefore,
      saleCurrent,
      dcBefore,
      dcCurrent,
      returnBefore,
      returnCurrent,
      purchaseReturnBefore,
      purchaseReturnCurrent,
      transferInBefore,
      transferInCurrent,
      transferOutBefore,
      transferOutCurrent,
      replacementBefore,
      replacementCurrent,
      adjBefore,
      adjCurrent,
    };
  },

};
