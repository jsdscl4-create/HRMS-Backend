import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { Vendor } from "../../setups/productSetup/vendor/vendor.model.js";
import { Location } from "../../setups/userSetups/location/location.model.js";
import { Store } from "../../setups/userSetups/store/store.model.js";
import { Rc } from "../../transactions/rc/rc.model.js";
import { oidList } from "../../../utils/reportLookups.js";
import { asNum } from "../../../utils/number.js";
import { rcPostStatusMatch } from "./rcReport.status.js";

const text = (value) => String(value ?? "").trim();

const ensureIndexes = (() => {
  let ready = null;
  return async () => {
    if (ready) return ready;
    ready = Rc.collection
      .createIndexes([
        { key: { RcDate: 1, Store: 1, Location: 1, Vendor: 1 } },
        { key: { RcDate: 1, PostStatus: 1 } },
      ])
      .catch(() => null);
    return ready;
  };
})();

export class RcReportRepository {
  async findRawLines(filters = {}) {
    await ensureIndexes();

    const match = {
      RcDate: {
        $gte: String(filters.startDate),
        $lte: String(filters.endDate),
      },
    };

    const storeValues = oidList(
      filters.storeIds?.length
        ? filters.storeIds
        : filters.storeId
          ? [filters.storeId]
          : [],
    );
    if (storeValues.length) match.Store = { $in: storeValues };

    const locationValues = oidList(
      filters.locationId ? [filters.locationId] : [],
    );
    if (locationValues.length) match.Location = { $in: locationValues };

    const vendorValues = oidList(filters.vendorIds || []);
    if (vendorValues.length) match.Vendor = { $in: vendorValues };

    const statusMatch = rcPostStatusMatch(filters.status);
    if (statusMatch) Object.assign(match, statusMatch);

    const productValues = oidList(filters.productIds || []);
    const pipeline = [
      { $match: match },
      { $unwind: "$RcData" },
      {
        $addFields: {
          // Live DB uses product/totalBox; new schema uses productId/ctn/box.
          _product: { $ifNull: ["$RcData.product", "$RcData.productId"] },
          _ctn: {
            $ifNull: ["$RcData.ctn", { $ifNull: ["$RcData.carton", 0] }],
          },
          _looseBox: { $ifNull: ["$RcData.box", 0] },
          _totalBox: { $ifNull: ["$RcData.totalBox", 0] },
        },
      },
    ];

    if (productValues.length) {
      pipeline.push({ $match: { _product: { $in: productValues } } });
    }

    // Legacy: Box is inside group _id — does NOT sum duplicate lines.
    // Keep ctn/loose/total so service can convert ctn × BoxinCarton → boxes.
    pipeline.push(
      {
        $group: {
          _id: {
            product: "$_product",
            PostStatus: "$PostStatus",
            invoice: "$RcCode",
            Vendor: "$Vendor",
            RCDate: "$RcDate",
            Store: "$Store",
            SalesFlowRef: "$SalesFlowRef",
            Location: "$Location",
            Ctn: "$_ctn",
            LooseBox: "$_looseBox",
            TotalBox: "$_totalBox",
          },
        },
      },
      {
        $project: {
          _id: 0,
          product: "$_id.product",
          PostStatus: "$_id.PostStatus",
          date: "$_id.RCDate",
          Store: "$_id.Store",
          Vendor: "$_id.Vendor",
          Location: "$_id.Location",
          invoice: "$_id.invoice",
          SalesFlowRef: "$_id.SalesFlowRef",
          Ctn: "$_id.Ctn",
          LooseBox: "$_id.LooseBox",
          TotalBox: "$_id.TotalBox",
        },
      },
      {
        $sort: { invoice: 1, date: 1 },
      },
    );

    return Rc.collection.aggregate(pipeline, { allowDiskUse: true }).toArray();
  }

  async loadLookups(rows) {
    const productIds = new Set();
    const vendorIds = new Set();
    const storeIds = new Set();
    const locationIds = new Set();

    for (const row of rows) {
      if (row.product) productIds.add(String(row.product));
      if (row.Vendor) vendorIds.add(String(row.Vendor));
      if (row.Store) storeIds.add(String(row.Store));
      if (row.Location) locationIds.add(String(row.Location));
    }

    const [products, vendors, stores, locations] = await Promise.all([
      productIds.size
        ? Sku.collection
            .find(
              { _id: { $in: oidList([...productIds]) } },
              {
                projection: {
                  ProductName: 1,
                  salesFlowRef: 1,
                  code: 1,
                  CodeRef: 1,
                  HSCODE: 1,
                  BoxinCarton: 1,
                  PcsinBox: 1,
                  GRAM: 1,
                },
              },
            )
            .toArray()
        : [],
      vendorIds.size
        ? Vendor.collection
            .find(
              { _id: { $in: oidList([...vendorIds]) } },
              { projection: { VendorName: 1, name: 1, code: 1 } },
            )
            .toArray()
        : [],
      storeIds.size
        ? Store.collection
            .find(
              { _id: { $in: oidList([...storeIds]) } },
              { projection: { StoreName: 1, code: 1 } },
            )
            .toArray()
        : [],
      locationIds.size
        ? Location.collection
            .find(
              { _id: { $in: oidList([...locationIds]) } },
              { projection: { LocationName: 1, name: 1 } },
            )
            .toArray()
        : [],
    ]);

    return {
      productById: new Map(
        products.map((doc) => [
          String(doc._id),
          {
            productName: text(doc.ProductName) || "Unknown Product",
            code:
              text(doc.salesFlowRef) ||
              text(doc.code) ||
              text(doc.CodeRef) ||
              "N/A",
            Hscode: text(doc.HSCODE),
            BoxinCarton: asNum(doc.BoxinCarton),
            PcsinBox: asNum(doc.PcsinBox),
          },
        ]),
      ),
      vendorById: new Map(
        vendors.map((doc) => [
          String(doc._id),
          text(doc.VendorName) || text(doc.name) || "Unknown Vendor",
        ]),
      ),
      storeById: new Map(
        stores.map((doc) => [
          String(doc._id),
          text(doc.StoreName) || text(doc.code) || "N/A",
        ]),
      ),
      locationById: new Map(
        locations.map((doc) => [
          String(doc._id),
          text(doc.LocationName) || text(doc.name) || "N/A",
        ]),
      ),
    };
  }
}
