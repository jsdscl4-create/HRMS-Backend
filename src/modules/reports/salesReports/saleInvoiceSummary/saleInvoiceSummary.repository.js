import mongoose from "mongoose";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { DistributorZsm } from "../../../setups/distributorSetups/distributorZsm/distributorZsm.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../../../transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import { idMatchList, toObjectId } from "../../../../utils/objectId.js";
import {
  resolveVoucherAmount,
  voucherAmountExpr,
} from "../../../../utils/voucherAmount.js";

const AGG_OPTS = { allowDiskUse: true };

/**
 * Match string or ObjectId ids. Queries go through the native collection,
 * so operators stay intact and Mongoose does not recast them.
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
  return { [field]: { $in: values } };
};

const asNum = (value) => resolveVoucherAmount(value);

const isDistributorReturn = (doc = {}) => {
  const flag = doc.isDistributor;
  const clientModel = String(doc.ClientModel || "").trim().toLowerCase();
  return (
    flag === true ||
    flag === 1 ||
    ["true", "1"].includes(String(flag ?? "").trim().toLowerCase()) ||
    clientModel === Distributor.modelName.toLowerCase() ||
    clientModel === "distributor"
  );
};

/** Coerce a line field to double inside $reduce (handles string/null). */
const lineNum = (field) => voucherAmountExpr(`$$this.${field}`);

const reduceSum = (field) => ({
  $reduce: {
    input: { $ifNull: ["$SalesData", []] },
    initialValue: 0,
    in: { $add: ["$$value", lineNum(field)] },
  },
});

const reduceSumDist = (field) => ({
  $reduce: {
    input: { $ifNull: ["$InvoiceData", []] },
    initialValue: 0,
    in: {
      $add: [
        "$$value",
        voucherAmountExpr(`$$this.${field}`),
      ],
    },
  },
});

/**
 * Sales line discount / marketing helpers — same math as sumSalesLines().
 * offers = RToffer+…+SpecialTO+Claimable+UnClaimable
 * discount = diBspass + offers - Claimable - UnClaimable
 */
const salesOffersExpr = {
  $add: [
    lineNum("RToffer"),
    lineNum("WToffer"),
    lineNum("RpDrive"),
    lineNum("WHOLESALEDEAL"),
    lineNum("RTWholeSale"),
    lineNum("SubDisTPromotion"),
    lineNum("TradeOffer"),
    lineNum("HOTZONEDRIVE"),
    lineNum("SPECIALDISCOUNT"),
    lineNum("SpecialTO"),
    lineNum("ClaimableSpecialTO"),
    lineNum("UnClaimableSpecialTO"),
  ],
};

const salesDiscountExpr = {
  $add: [
    lineNum("diBspass"),
    salesOffersExpr,
    { $multiply: [lineNum("ClaimableSpecialTO"), -1] },
    { $multiply: [lineNum("UnClaimableSpecialTO"), -1] },
  ],
};

const DIMENSIONS = [
  {
    idKey: "clientId",
    docKey: "clientDoc",
    collection: () => Customer.collection.name,
    projection: {
      code: 1,
      CutomerName: 1,
      SalesFlowRef: 1,
      NTN: 1,
      STN: 1,
      Locality: 1,
      Terrotory: 1,
      City: 1,
      OrderBooker: 1,
    },
  },
  {
    idKey: "distributorId",
    docKey: "distributorDoc",
    collection: () => Distributor.collection.name,
    projection: {
      code: 1,
      DistrbutorSystemCode: 1,
      DistrbutorName: 1,
      DistributorName: 1,
      name: 1,
      City: 1,
      Zone: 1,
      Region: 1,
      OrderBooker: 1,
    },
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
  {
    idKey: "orderBookerId",
    docKey: "orderBookerDoc",
    collection: () => OrderBooker.collection.name,
    projection: { code: 1, OrderBookerName: 1, OrderBookerCode: 1, name: 1 },
  },
];

/** Which master data to hydrate for each summary mode. */
const DIMS_FOR_SUMMARY = {
  invoiceWise: ["client", "distributor", "store", "location", "orderBooker", "geo"],
  invoiceWiseWithGst: [
    "client",
    "distributor",
    "store",
    "location",
    "orderBooker",
    "geo",
  ],
  regionAndCityWise: ["client", "distributor", "store", "geo", "orderBooker"],
  customerWise: ["client", "distributor", "geo", "orderBooker"],
  customerWiseNew: ["client", "distributor", "geo", "orderBooker"],
  orderBookerWise: ["orderBooker", "distributor", "geo"],
  productWise: ["store"],
  productAndClientWise: ["client", "distributor", "store"],
};

const oidCache = () => {
  const cache = new Map();
  return (v) => {
    const key = String(v ?? "").trim();
    if (!key) return null;
    if (!cache.has(key)) cache.set(key, toObjectId(key) || null);
    return cache.get(key);
  };
};

const loadByIds = async (db, collectionName, ids, projection) => {
  if (!ids.size) return new Map();
  let docs = [];
  try {
    docs = await db
      .collection(collectionName)
      .find({ _id: { $in: idMatchList([...ids.keys()]) } }, { projection })
      .toArray();
  } catch {
    docs = [];
  }
  return new Map(docs.map((doc) => [String(doc._id), doc]));
};

const attachDimensions = async (rows, needed) => {
  const db = mongoose.connection.db;
  const oid = oidCache();
  const want = new Set(needed);

  const dimKeys = [];
  if (want.has("client")) dimKeys.push("clientId");
  if (want.has("distributor")) dimKeys.push("distributorId");
  if (want.has("store")) dimKeys.push("storeId");
  if (want.has("location")) dimKeys.push("locationId");
  if (want.has("orderBooker")) dimKeys.push("orderBookerId");

  for (const row of rows) {
    for (const idKey of dimKeys) row[idKey] = oid(row[idKey]);
  }

  const dims = DIMENSIONS.filter((d) => dimKeys.includes(d.idKey));
  await Promise.all(
    dims.map(async ({ idKey, docKey, collection, projection }) => {
      const unique = new Map();
      for (const row of rows) {
        if (row[idKey]) unique.set(String(row[idKey]), row[idKey]);
      }
      if (!unique.size) return;

      const collectionName =
        typeof collection === "function" ? collection() : collection;
      const byId = await loadByIds(db, collectionName, unique, projection);
      for (const row of rows) {
        if (row[idKey]) row[docKey] = byId.get(String(row[idKey]));
      }
    }),
  );
};

/** Resolve City / Zone / Region / distributor order booker names from distributor docs. */
const attachDistributorGeography = async (rows, { needBooker = true } = {}) => {
  const db = mongoose.connection.db;
  const oid = oidCache();
  const cityIds = new Map();
  const zoneIds = new Map();
  const regionIds = new Map();
  const bookerIds = new Map();

  for (const row of rows) {
    // Booker saved on the row itself (e.g. distributor return) and not found yet
    if (needBooker && !row.orderBookerDoc) {
      const own = oid(row.orderBookerId);
      if (own) bookerIds.set(String(own), own);
    }

    const distributor = row.distributorDoc;
    if (!distributor) continue;

    const cityId = oid(distributor.City);
    const zoneId = oid(distributor.Zone);
    const regionId = oid(distributor.Region);
    const bookerId = oid(distributor.OrderBooker);

    if (cityId) {
      cityIds.set(String(cityId), cityId);
      row.cityId = cityId;
    }
    if (zoneId) {
      zoneIds.set(String(zoneId), zoneId);
      row.zoneId = zoneId;
    }
    if (regionId) {
      regionIds.set(String(regionId), regionId);
      row.regionId = regionId;
    }
    if (needBooker && bookerId) {
      bookerIds.set(String(bookerId), bookerId);
      if (!row.orderBookerId) row.orderBookerId = bookerId;
    }
  }

  const [cities, zones, regions, bookers] = await Promise.all([
    loadByIds(db, "cities", cityIds, { CityName: 1, Region: 1 }),
    loadByIds(db, "zones", zoneIds, { ZoneName: 1, Region: 1 }),
    loadByIds(db, "regions", regionIds, { RegionName: 1 }),
    needBooker
      ? loadByIds(db, "ditributor-orderbookers", bookerIds, {
        OrderBookerName: 1,
        name: 1,
      })
      : Promise.resolve(new Map()),
  ]);

  for (const row of rows) {
    if (row.cityId) row.cityDoc = cities.get(String(row.cityId));
    if (row.zoneId) row.zoneDoc = zones.get(String(row.zoneId));
    if (row.regionId) row.regionDoc = regions.get(String(row.regionId));
    if (needBooker && row.orderBookerId && !row.orderBookerDoc) {
      row.orderBookerDoc = bookers.get(String(row.orderBookerId));
    }
  }
};

/** Chain: Customer -> Booker -> ZSM -> Zone -> Region. */
const LINKS = {
  customerBooker: "OrderBooker",
  customerCity: "City",
  bookerZsm: "Zsm",
  zsmZone: "Zone",
  zsmName: "ZsmName",
  zoneRegion: "Region",
};

const attachCustomerHierarchy = async (rows) => {
  const db = mongoose.connection.db;
  const oid = oidCache();
  const customerRows = rows.filter((row) => row.clientDoc);
  if (!customerRows.length) return;

  const load = async (collectionName, values, projection) => {
    const ids = new Map();
    for (const value of values) {
      const id = oid(value);
      if (id) ids.set(String(id), id);
    }
    return loadByIds(db, collectionName, ids, projection);
  };
  // SalesInvoiceReturn records may not store an OrderBooker. Resolve those
  // through Client; regular SalesInvoice rows keep their saved booker first.
  const bookerIdOf = (row) =>
    row.source === "return"
      ? row.clientDoc[LINKS.customerBooker] || row.orderBookerId
      : row.orderBookerId || row.clientDoc[LINKS.customerBooker];
  const bookerKeyOf = (value) =>
    String(value?._id ?? value ?? "").trim();

  const bookerIds = customerRows.map(bookerIdOf);
  const [bookers, distributorBookers] = await Promise.all([
    load(
      OrderBooker.collection.name,
      bookerIds,
      {
        OrderBookerName: 1,
        OrderBookerCode: 1,
        code: 1,
        name: 1,
        Zsm: 1,
        ZSM: 1,
      },
    ),
    load(
      DistributorOrderBooker.collection.name,
      bookerIds,
      { OrderBookerName: 1, code: 1, Zsm: 1, ZSM: 1 },
    ),
  ]);
  // Sales invoices reference Product-OrderBooker, while ZSM is assigned on
  // Ditributor-OrderBooker. Link the two records by their shared booker name
  // when their Mongo IDs differ.
  const escapeRegex = (value) =>
    String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const bookerNames = [
    ...new Set(
      [...bookers.values()]
        .map((booker) => String(booker.OrderBookerName || "").trim())
        .filter(Boolean),
    ),
  ];
  const externalBookerIds = [
    ...new Set(bookerIds.map(bookerKeyOf).filter(Boolean)),
  ];
  const distributorBookerMatch = [];
  if (bookerNames.length) {
    distributorBookerMatch.push(
      ...bookerNames.map((name) => ({
        OrderBookerName: new RegExp(`^${escapeRegex(name)}$`, "i"),
      })),
    );
  }
  if (externalBookerIds.length) {
    distributorBookerMatch.push({ OrderBookerID: { $in: externalBookerIds } });
  }
  const namedDistributorBookers = distributorBookerMatch.length
    ? await db
        .collection(DistributorOrderBooker.collection.name)
        .find(
          { $or: distributorBookerMatch },
          {
            projection: {
              OrderBookerName: 1,
              OrderBookerID: 1,
              code: 1,
              Zsm: 1,
              ZSM: 1,
            },
          },
        )
        .toArray()
    : [];
  const distributorBookersById = new Map(
    namedDistributorBookers.map((booker) => [String(booker._id), booker]),
  );
  const distributorBookersByExternalId = new Map(
    namedDistributorBookers
      .filter((booker) => booker.OrderBookerID)
      .map((booker) => [
        String(booker.OrderBookerID).trim().toLowerCase(),
        booker,
      ]),
  );
  const distributorBookersByName = new Map(
    namedDistributorBookers.map((booker) => [
      String(booker.OrderBookerName || "").trim().toLowerCase(),
      booker,
    ]),
  );
  const hierarchyBookerOf = (row) => {
    const id = bookerKeyOf(bookerIdOf(row));
    const direct =
      distributorBookers.get(id) ||
      distributorBookersById.get(id) ||
      distributorBookersByExternalId.get(id.toLowerCase());
    if (direct) return direct;
    const productBooker = bookers.get(String(id));
    const name = String(productBooker?.OrderBookerName || "")
      .trim()
      .toLowerCase();
    return distributorBookersByName.get(name) || null;
  };
  const hierarchyBookers = customerRows.map(hierarchyBookerOf);
  const zsmIdOf = (booker) =>
    booker?.[LINKS.bookerZsm] || booker?.ZSM || null;
  const zsmDocs = await db
    .collection(DistributorZsm.collection.name)
    .find({}, { projection: { [LINKS.zsmName]: 1, [LINKS.zsmZone]: 1 } })
    .toArray();
  const zsms = new Map(zsmDocs.map((zsm) => [String(zsm._id), zsm]));
  const linkedZsms = customerRows
    .map((row, index) =>
      zsmIdOf(hierarchyBookers[index]) ||
      zsmIdOf(bookers.get(String(bookerIdOf(row)))),
    )
    .map((id) => zsms.get(String(id)))
    .filter(Boolean);
  const zones = await load(
    "zones",
    linkedZsms.map((zsm) => zsm[LINKS.zsmZone]),
    { ZoneName: 1, [LINKS.zoneRegion]: 1 },
  );
  const regions = await load(
    "regions",
    [...zones.values()].map((z) => z[LINKS.zoneRegion]),
    { RegionName: 1 },
  );
  const cities = await load(
    "cities",
    customerRows.map((row) => row.clientDoc[LINKS.customerCity]),
    { CityName: 1 },
  );

  for (const row of customerRows) {
    const bookerId = bookerIdOf(row);
    const productBooker = bookers.get(String(bookerId));
    const hierarchyBooker = hierarchyBookerOf(row);
    const booker = hierarchyBooker || productBooker;
    const zsmId = zsmIdOf(hierarchyBooker) || zsmIdOf(productBooker);
    const zsm = zsms.get(String(zsmId));
    const zone = zones.get(String(zsm?.[LINKS.zsmZone]));

    if (booker) {
      row.orderBookerId = oid(bookerId);
      row.orderBookerDoc = booker;
    }
    row.zsmName = zsm?.[LINKS.zsmName] || zsm?.name || "";
    row.zoneDoc = zone;
    row.regionDoc = regions.get(String(zone?.[LINKS.zoneRegion]));
    row.cityDoc = cities.get(String(row.clientDoc[LINKS.customerCity]));
  }
};

/** Index-friendly order: PostStatus → Store → SalesInvoiceDate. */
const buildSalesMatch = ({ startDate, endDate, store, storeIds, location }) => {
  const match = {
    PostStatus: true,
    SalesInvoiceDate: {
      $gte: String(startDate),
      $lte: String(endDate),
    },
  };
  Object.assign(
    match,
    idEq("Store", storeIds?.length ? storeIds : store),
    idEq("Location", location),
  );
  return match;
};

/**
 * Distributor / PCL invoices — same as old SalesinvoiceSummry: NO PostStatus filter.
 * Live PCL docs use legacy values ("true", "Send"), not only model enum "Posted".
 */
const buildDistributorMatch = ({ startDate, endDate, store, storeIds }) => {
  const match = {
    InvoiceDate: {
      $gte: String(startDate),
      $lte: String(endDate),
    },
  };
  Object.assign(match, idEq("Store", storeIds?.length ? storeIds : store));
  return match;
};

/** Posted sales returns — old popup merges these as negative invoice rows. */
const buildSalesReturnMatch = ({ startDate, endDate, store, storeIds, location }) => {
  const match = {
    PostStatus: true,
    SalesInvoiceReturnDate: {
      $gte: String(startDate),
      $lte: String(endDate),
    },
  };
  Object.assign(
    match,
    idEq("Store", storeIds?.length ? storeIds : store),
    idEq("Location", location),
  );
  return match;
};

/** Prefer legacy SalesReturnData when present; else SalesData. */
const returnLinesExpr = {
  $let: {
    vars: {
      legacy: { $ifNull: ["$SalesReturnData", []] },
      modern: { $ifNull: ["$SalesData", []] },
    },
    in: {
      $cond: [
        { $gt: [{ $size: "$$legacy" }, 0] },
        "$$legacy",
        "$$modern",
      ],
    },
  },
};

const reduceSumOn = (linesExpr, field) => ({
  $reduce: {
    input: linesExpr,
    initialValue: 0,
    in: {
      $add: [
        "$$value",
        voucherAmountExpr(`$$this.${field}`),
      ],
    },
  },
});

/** Old dump: return discount = sum of offer parts (SpecialTO included). */
const returnDiscountExpr = (linesExpr) => ({
  $reduce: {
    input: linesExpr,
    initialValue: 0,
    in: {
      $add: [
        "$$value",
        {
          $add: [
            voucherAmountExpr("$$this.diBspass"),
            voucherAmountExpr("$$this.RToffer"),
            voucherAmountExpr("$$this.WToffer"),
            voucherAmountExpr("$$this.RpDrive"),
            voucherAmountExpr("$$this.WHOLESALEDEAL"),
            voucherAmountExpr("$$this.RTWholeSale"),
            voucherAmountExpr("$$this.SubDisTPromotion"),
            voucherAmountExpr("$$this.TradeOffer"),
            voucherAmountExpr("$$this.HOTZONEDRIVE"),
            voucherAmountExpr("$$this.SPECIALDISCOUNT"),
            voucherAmountExpr("$$this.SpecialTO"),
          ],
        },
      ],
    },
  },
});

/** Slim line fields for product-wise path (avoid shipping unused offer cols on dist). */
const SALES_LINE_PROJECTION = {
  SalesInvoice: 1,
  SalesInvoiceDate: 1,
  Store: 1,
  Location: 1,
  Client: 1,
  OrderBooker: 1,
  "SalesData.totalBox": 1,
  "SalesData.unit": 1,
  "SalesData.Gst": 1,
  "SalesData.TotalValueExclGst": 1,
  "SalesData.netAmunt": 1,
  "SalesData.AdvanceTax": 1,
  "SalesData.diBspass": 1,
  "SalesData.RToffer": 1,
  "SalesData.WToffer": 1,
  "SalesData.RpDrive": 1,
  "SalesData.WHOLESALEDEAL": 1,
  "SalesData.RTWholeSale": 1,
  "SalesData.SubDisTPromotion": 1,
  "SalesData.TradeOffer": 1,
  "SalesData.HOTZONEDRIVE": 1,
  "SalesData.SPECIALDISCOUNT": 1,
  "SalesData.SpecialTO": 1,
  "SalesData.ClaimableSpecialTO": 1,
  "SalesData.UnClaimableSpecialTO": 1,
  "SalesData.product": 1,
};

const DISTRIBUTOR_LINE_PROJECTION = {
  DitributorInvoiceCode: 1,
  InvoiceDate: 1,
  Store: 1,
  Distrbutor: 1,
  "InvoiceData.DeliveredBox": 1,
  "InvoiceData.totalBox": 1,
  "InvoiceData.carton": 1,
  "InvoiceData.unit": 1,
  "InvoiceData.Gst": 1,
  "InvoiceData.Amount": 1,
  "InvoiceData.GrossAmount": 1,
  "InvoiceData.netAmount": 1,
  "InvoiceData.netAmunt": 1,
  "InvoiceData.discount": 1,
  "InvoiceData.SpecialTO": 1,
  "InvoiceData.specialdiscount": 1,
  "InvoiceData.ClaimableSpecialTO": 1,
  "InvoiceData.UnClaimableSpecialTO": 1,
  "InvoiceData.product": 1,
};

const salesLineDiscount = (line) => {
  const diBspass = asNum(line.diBspass);
  const offers =
    asNum(line.RToffer) +
    asNum(line.WToffer) +
    asNum(line.RpDrive) +
    asNum(line.WHOLESALEDEAL) +
    asNum(line.RTWholeSale) +
    asNum(line.SubDisTPromotion) +
    asNum(line.TradeOffer) +
    asNum(line.HOTZONEDRIVE) +
    asNum(line.SPECIALDISCOUNT) +
    asNum(line.SpecialTO) +
    asNum(line.ClaimableSpecialTO) +
    asNum(line.UnClaimableSpecialTO);
  return diBspass + offers - asNum(line.ClaimableSpecialTO) - asNum(line.UnClaimableSpecialTO);
};

const attachProducts = async (rows) => {
  const db = mongoose.connection.db;
  const oid = oidCache();
  const productIds = new Map();

  for (const row of rows) {
    const productId = oid(row.productId);
    if (!productId) continue;
    row.productId = productId;
    productIds.set(String(productId), productId);
  }

  const products = await loadByIds(db, "products", productIds, {
    code: 1,
    ProductName: 1,
    name: 1,
    salesFlowRef: 1,
    BoxinCarton: 1,
    PcsinBox: 1,
    GRAM: 1,
    MasterSKu: 1,
    TPPurchase: 1,
    OpeningRate: 1,
    PurchaseDiscountPer: 1,
  });

  const masterIds = new Map();
  for (const product of products.values()) {
    const masterId = oid(product.MasterSKu);
    if (masterId) masterIds.set(String(masterId), masterId);
  }
  const masters = await loadByIds(db, "product-masterskus", masterIds, {
    Brand: 1,
    MasterSkuName: 1,
  });

  const brandIds = new Map();
  for (const master of masters.values()) {
    const brandId = oid(master.Brand);
    if (brandId) brandIds.set(String(brandId), brandId);
  }
  const brands = await loadByIds(db, "product-brands", brandIds, {
    BrandName: 1,
    category: 1,
  });

  const categoryIds = new Map();
  for (const brand of brands.values()) {
    const categoryId = oid(brand.category);
    if (categoryId) categoryIds.set(String(categoryId), categoryId);
  }
  const categories = await loadByIds(db, "product-categories", categoryIds, {
    CategoryName: 1,
  });

  for (const row of rows) {
    if (!row.productId) continue;
    const product = products.get(String(row.productId));
    row.productDoc = product;
    const master = product?.MasterSKu
      ? masters.get(String(product.MasterSKu))
      : null;
    const brand = master?.Brand ? brands.get(String(master.Brand)) : null;
    const category = brand?.category
      ? categories.get(String(brand.category))
      : null;
    row.brandName = brand?.BrandName || "";
    row.categoryName = category?.CategoryName || "";
    row.gram = asNum(product?.GRAM);
    const purchase = Number(product?.TPPurchase);
    const opening = Number(product?.OpeningRate);
    const discountPer = Number(product?.PurchaseDiscountPer);
    const keep = Number.isFinite(discountPer) ? 1 - discountPer / 100 : 1;
    const rate =
      Number.isFinite(purchase) && purchase > 0
        ? purchase * keep
        : Number.isFinite(opening)
          ? opening * keep
          : 0;
    row.costRate = rate;
    const boxInCarton = asNum(product?.BoxinCarton);
    if (!asNum(row.carton) && boxInCarton > 0 && asNum(row.box) > 0) {
      row.carton = asNum(row.box) / boxInCarton;
    }
    row.kg = (asNum(row.box) * asNum(product?.GRAM)) / 1000;
    row.cost = asNum(row.box) * rate;
  }
};

const addQty = (qtyByProduct, productId, qty) => {
  const id = String(productId || "").trim();
  const boxes = asNum(qty);
  if (!id || !boxes) return;
  qtyByProduct.set(id, (qtyByProduct.get(id) || 0) + boxes);
};

/** Same rate stock uses: TP purchase, otherwise opening rate. */
const loadCostRates = async (qtyMaps) => {
  const ids = new Map();
  for (const qtyByProduct of qtyMaps) {
    if (!qtyByProduct) continue;
    for (const id of qtyByProduct.keys()) {
      if (ids.has(id)) continue;
      const objectId = toObjectId(id);
      if (objectId) ids.set(id, objectId);
    }
  }
  if (!ids.size) return { rates: new Map(), boxInCartonByProduct: new Map() };

  const docs = await mongoose.connection.db
    .collection("products")
    .find(
      { _id: { $in: idMatchList([...ids.keys()]) } },
      {
        projection: {
          TPPurchase: 1,
          OpeningRate: 1,
          PurchaseDiscountPer: 1,
          BoxinCarton: 1,
        },
      },
    )
    .toArray();

  const rates = new Map();
  const boxInCartonByProduct = new Map();
  for (const doc of docs) {
    const purchase = Number(doc.TPPurchase);
    const opening = Number(doc.OpeningRate);
    const discountPer = Number(doc.PurchaseDiscountPer);
    const keep = Number.isFinite(discountPer) ? 1 - discountPer / 100 : 1;
    const rate =
      Number.isFinite(purchase) && purchase > 0
        ? purchase * keep
        : Number.isFinite(opening)
          ? opening * keep
          : 0;
    rates.set(String(doc._id), rate);
    boxInCartonByProduct.set(String(doc._id), asNum(doc.BoxinCarton));
  }
  return { rates, boxInCartonByProduct };
};

/** Missing or 0 BoxinCarton counts as 1. */
const cartonPack = (boxInCarton) => {
  const pack = asNum(boxInCarton);
  return pack > 0 ? pack : 1;
};

/** Sum per product qty / BoxinCarton. Same product lines share one pack size. */
const applyCartons = (rows, boxInCartonByProduct) => {
  for (const row of rows) {
    let carton = 0;
    if (row.qtyByProduct) {
      for (const [id, qty] of row.qtyByProduct) {
        carton += qty / cartonPack(boxInCartonByProduct.get(id));
      }
    }
    row.carton = carton;
  }
};

const applyCost = (rows, rates) => {
  for (const row of rows) {
    let cost = 0;
    if (row.qtyByProduct) {
      for (const [id, qty] of row.qtyByProduct) {
        cost += qty * (rates.get(id) || 0);
      }
    }
    row.cost = cost;
    delete row.qtyByProduct;
  }
};

const productQtysToMap = (pairs) => {
  const qtyByProduct = new Map();
  if (!Array.isArray(pairs)) return qtyByProduct;
  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    addQty(qtyByProduct, pair?.p, pair?.q);
  }
  return qtyByProduct;
};

/** Invoice-level sales pipeline: sum lines in Mongo, ship compact product qtys only. */
const salesInvoiceAggPipeline = (filters) => [
  { $match: buildSalesMatch(filters) },
  {
    $project: {
      _id: 0,
      invoice: "$SalesInvoice",
      date: "$SalesInvoiceDate",
      storeId: "$Store",
      locationId: "$Location",
      clientId: "$Client",
      orderBookerId: "$OrderBooker",
      salesFlowRef: { $ifNull: ["$SalesFlowRef", ""] },
      tts: voucherAmountExpr("$TTS"),
      totalAmount: voucherAmountExpr("$TotalAmount"),
      totalBox: reduceSum("totalBox"),
      gst: reduceSum("Gst"),
      grossAmount: reduceSum("TotalValueExclGst"),
      netAmount: reduceSum("netAmunt"),
      advanceTax: reduceSum("AdvanceTax"),
      specialTo: reduceSum("SpecialTO"),
      specialDiscount: reduceSum("SPECIALDISCOUNT"),
      claimedScheme: reduceSum("ClaimableSpecialTO"),
      unclaimedScheme: reduceSum("UnClaimableSpecialTO"),
      discount: {
        $reduce: {
          input: { $ifNull: ["$SalesData", []] },
          initialValue: 0,
          in: { $add: ["$$value", salesDiscountExpr] },
        },
      },
      marketingExpense: {
        $reduce: {
          input: { $ifNull: ["$SalesData", []] },
          initialValue: 0,
          in: { $add: ["$$value", salesOffersExpr] },
        },
      },
      productQtys: {
        $map: {
          input: { $ifNull: ["$SalesData", []] },
          as: "l",
          in: {
            p: "$$l.product",
            q: voucherAmountExpr("$$l.totalBox"),
          },
        },
      },
    },
  },
];

const distributorInvoiceAggPipeline = (filters) => [
  { $match: buildDistributorMatch(filters) },
  {
    $project: {
      _id: 0,
      invoice: "$DitributorInvoiceCode",
      date: "$InvoiceDate",
      storeId: "$Store",
      distributorId: "$Distrbutor",
      tts: voucherAmountExpr("$LessAdvanceDis"),
      totalAmount: voucherAmountExpr("$TotalAmount"),
      addFreightAmount: voucherAmountExpr("$AddAmount"),
      lessFreightAmount: voucherAmountExpr("$LessAmount"),
      totalBox: reduceSumDist("DeliveredBox"),
      gst: reduceSumDist("Gst"),
      grossAmount: reduceSumDist("Amount"),
      netAmount: reduceSumDist("netAmount"),
      discount: reduceSumDist("discount"),
      specialTo: reduceSumDist("SpecialTO"),
      specialDiscount: {
        $reduce: {
          input: { $ifNull: ["$InvoiceData", []] },
          initialValue: 0,
          in: {
            $add: [
              "$$value",
              {
                $cond: [
                  { $eq: ["$$this.specialdiscount", "NaN"] },
                  0,
                  voucherAmountExpr("$$this.specialdiscount"),
                ],
              },
            ],
          },
        },
      },
      claimedScheme: reduceSumDist("ClaimableSpecialTO"),
      unclaimedScheme: reduceSumDist("UnClaimableSpecialTO"),
      marketingExpense: {
        $reduce: {
          input: { $ifNull: ["$InvoiceData", []] },
          initialValue: 0,
          in: {
            $add: [
              "$$value",
              {
                $multiply: [
                  voucherAmountExpr("$$this.Amount"),
                  0.02,
                ],
              },
            ],
          },
        },
      },
      productQtys: {
        $map: {
          input: { $ifNull: ["$InvoiceData", []] },
          as: "l",
          in: {
            p: "$$l.product",
            q: voucherAmountExpr("$$l.DeliveredBox"),
          },
        },
      },
    },
  },
];

/**
 * Sales returns — same as old SalesDump + mergeSalesReturnInvoices:
 * stored positive in DB, report ships them as negatives.
 */
const salesReturnAggPipeline = (filters) => [
  { $match: buildSalesReturnMatch(filters) },
  { $addFields: { _lines: returnLinesExpr } },
  {
    $project: {
      _id: 0,
      invoice: "$SalesReturnNumber",
      date: "$SalesInvoiceReturnDate",
      storeId: "$Store",
      locationId: "$Location",
      clientId: "$Client",
      isDistributor: {
        $or: [
          { $eq: ["$isDistributor", true] },
          { $eq: ["$isDistributor", "true"] },
          { $eq: ["$ClientModel", Distributor.modelName] },
          { $eq: ["$ClientModel", "Distributor"] },
        ],
      },
      ClientModel: 1,
      orderBookerId: "$OrderBooker",
      salesFlowRef: { $ifNull: ["$SalesFlowRef", ""] },
      totalBox: reduceSumOn("$_lines", "totalBox"),
      gst: reduceSumOn("$_lines", "Gst"),
      grossAmount: reduceSumOn("$_lines", "TotalValueExclGst"),
      netAmount: reduceSumOn("$_lines", "netAmunt"),
      advanceTax: reduceSumOn("$_lines", "AdvanceTax"),
      specialTo: reduceSumOn("$_lines", "SpecialTO"),
      specialDiscount: reduceSumOn("$_lines", "SPECIALDISCOUNT"),
      claimedScheme: reduceSumOn("$_lines", "ClaimableSpecialTO"),
      unclaimedScheme: reduceSumOn("$_lines", "UnClaimableSpecialTO"),
      tts: reduceSumOn("$_lines", "TTS"),
      discount: returnDiscountExpr("$_lines"),
      productQtys: {
        $map: {
          input: "$_lines",
          as: "l",
          in: {
            p: "$$l.product",
            q: voucherAmountExpr("$$l.totalBox"),
          },
        },
      },
    },
  },
];

const neg = (value) => -asNum(value);

const RETURN_LINE_PROJECTION = {
  SalesReturnNumber: 1,
  SalesInvoiceReturnDate: 1,
  SalesFlowRef: 1,
  Store: 1,
  Location: 1,
  Client: 1,
  isDistributor: 1,
  ClientModel: 1,
  OrderBooker: 1,
  SalesReturnData: 1,
  SalesData: 1,
};

const returnLinesOf = (doc) => {
  const legacy = doc.SalesReturnData;
  if (Array.isArray(legacy) && legacy.length) return legacy;
  return Array.isArray(doc.SalesData) ? doc.SalesData : [];
};

export class SaleInvoiceSummaryRepository {
  /**
   * Posted sales + distributor invoices + sales returns (negated).
   * Line totals in Mongo ($reduce); full line arrays not shipped for invoices.
   * Matches old SalesinvoiceSummryPopup (mergeSalesReturnInvoices).
   */
  async findInvoiceRows(filters) {
    const [salesDocs, distributorDocs, returnDocs] = await Promise.all([
      SalesInvoice.collection
        .aggregate(salesInvoiceAggPipeline(filters), AGG_OPTS)
        .toArray(),
      DistrbutorInvoice.collection
        .aggregate(distributorInvoiceAggPipeline(filters), AGG_OPTS)
        .toArray(),
      SalesInvoiceReturn.collection
        .aggregate(salesReturnAggPipeline(filters), AGG_OPTS)
        .toArray(),
    ]);

    const salesRows = new Array(salesDocs.length);
    for (let i = 0; i < salesDocs.length; i++) {
      const doc = salesDocs[i];
      salesRows[i] = {
        source: "sales",
        invoice: doc.invoice,
        date: doc.date,
        storeId: doc.storeId,
        locationId: doc.locationId,
        clientId: doc.clientId,
        orderBookerId: doc.orderBookerId,
        salesFlowRef: doc.salesFlowRef || "",
        tts: asNum(doc.tts),
        totalAmount: asNum(doc.totalAmount),
        addFreightAmount: 0,
        lessFreightAmount: 0,
        totalBox: asNum(doc.totalBox),
        gst: asNum(doc.gst),
        grossAmount: asNum(doc.grossAmount),
        netAmount: asNum(doc.netAmount),
        advanceTax: asNum(doc.advanceTax),
        discount: asNum(doc.discount),
        specialTo: asNum(doc.specialTo),
        specialDiscount: asNum(doc.specialDiscount),
        claimedScheme: asNum(doc.claimedScheme),
        unclaimedScheme: asNum(doc.unclaimedScheme),
        marketingExpense: asNum(doc.marketingExpense),
        cost: 0,
        qtyByProduct: productQtysToMap(doc.productQtys),
      };
    }

    const distributorRows = new Array(distributorDocs.length);
    for (let i = 0; i < distributorDocs.length; i++) {
      const doc = distributorDocs[i];
      distributorRows[i] = {
        source: "distributor",
        invoice: doc.invoice,
        date: doc.date,
        storeId: doc.storeId,
        locationId: null,
        clientId: null,
        distributorId: doc.distributorId,
        orderBookerId: null,
        salesFlowRef: "",
        tts: asNum(doc.tts),
        totalAmount: asNum(doc.totalAmount),
        addFreightAmount: asNum(doc.addFreightAmount),
        lessFreightAmount: asNum(doc.lessFreightAmount),
        totalBox: asNum(doc.totalBox),
        gst: asNum(doc.gst),
        grossAmount: asNum(doc.grossAmount),
        netAmount: asNum(doc.netAmount),
        advanceTax: 0,
        discount: asNum(doc.discount),
        specialTo: asNum(doc.specialTo),
        specialDiscount: asNum(doc.specialDiscount),
        claimedScheme: asNum(doc.claimedScheme),
        unclaimedScheme: asNum(doc.unclaimedScheme),
        marketingExpense: asNum(doc.marketingExpense),
        cost: 0,
        qtyByProduct: productQtysToMap(doc.productQtys),
      };
    }

    // Returns: negate qty/amounts (old SalesDump asNegative + mergeSalesReturnInvoices)
    const returnRows = new Array(returnDocs.length);
    for (let i = 0; i < returnDocs.length; i++) {
      const doc = returnDocs[i];
      const isDist = isDistributorReturn(doc);
      const qtyByProduct = productQtysToMap(doc.productQtys);
      for (const [id, qty] of [...qtyByProduct.entries()]) {
        qtyByProduct.set(id, -qty);
      }
      const net = neg(doc.netAmount);
      returnRows[i] = {
        source: "return",
        invoice: doc.invoice,
        date: doc.date,
        storeId: doc.storeId,
        locationId: doc.locationId,
        clientId: isDist ? null : doc.clientId,
        distributorId: isDist ? doc.clientId : null,
        orderBookerId: doc.orderBookerId,
        salesFlowRef: doc.salesFlowRef || "",
        tts: neg(doc.tts),
        totalAmount: net,
        addFreightAmount: 0,
        lessFreightAmount: 0,
        totalBox: neg(doc.totalBox),
        gst: neg(doc.gst),
        grossAmount: neg(doc.grossAmount),
        netAmount: net,
        advanceTax: neg(doc.advanceTax),
        discount: neg(doc.discount),
        specialTo: neg(doc.specialTo),
        specialDiscount: neg(doc.specialDiscount),
        claimedScheme: neg(doc.claimedScheme),
        unclaimedScheme: neg(doc.unclaimedScheme),
        marketingExpense: 0,
        cost: 0,
        qtyByProduct,
      };
    }

    // Legacy SalesInvoiceReturn rows can have Client but no OrderBooker.
    // Inherit the booker from that customer's master before dimensions are
    // hydrated, so return values join the same booker / ZSM / zone groups.
    const oid = oidCache();
    const returnClientIds = new Map();
    for (const row of returnRows) {
      if (row.source !== "return" || !row.clientId) continue;
      const clientId = oid(row.clientId);
      if (clientId) returnClientIds.set(String(clientId), clientId);
    }
    const returnCustomers = await loadByIds(
      mongoose.connection.db,
      Customer.collection.name,
      returnClientIds,
      { OrderBooker: 1 },
    );
    for (const row of returnRows) {
      if (row.source !== "return" || !row.clientId) continue;
      const customer = returnCustomers.get(String(row.clientId));
      if (!row.orderBookerId && customer?.OrderBooker) {
        row.orderBookerId = customer.OrderBooker;
      }
    }

    const merged = [];
    if (salesRows.length) merged.push(...salesRows);
    if (distributorRows.length) merged.push(...distributorRows);
    if (returnRows.length) merged.push(...returnRows);

    if (merged.length) {
      const { rates, boxInCartonByProduct } = await loadCostRates(
        merged.map((row) => row.qtyByProduct),
      );
      applyCartons(merged, boxInCartonByProduct);
      applyCost(merged, rates);
    }
    return merged;
  }

  /** @deprecated Prefer findInvoiceRows (single round-trip + shared cost). */
  async findSalesInvoiceRows(filters) {
    const rows = await this.findInvoiceRows(filters);
    return rows.filter((r) => r.source === "sales");
  }

  /** @deprecated Prefer findInvoiceRows. */
  async findDistributorInvoiceRows(filters) {
    const rows = await this.findInvoiceRows(filters);
    return rows.filter((r) => r.source === "distributor");
  }

  async attachDimensions(rows, summary = "invoiceWise") {
    if (!rows.length) return rows;
    const needed = DIMS_FOR_SUMMARY[summary] || DIMS_FOR_SUMMARY.invoiceWise;
    await attachDimensions(rows, needed);
    if (needed.includes("geo") || needed.includes("orderBooker")) {
      await attachDistributorGeography(rows, {
        needBooker: needed.includes("orderBooker") || needed.includes("geo"),
      });
      await attachCustomerHierarchy(rows);
    }
    return rows;
  }

  async attachProducts(rows) {
    if (!rows.length) return rows;
    await attachProducts(rows);
    return rows;
  }

  /** One row per invoice line — used by productWise / productAndClientWise. */
  async findProductLineRows(filters) {
    const [salesDocs, distributorDocs, returnDocs] = await Promise.all([
      SalesInvoice.collection
        .find(buildSalesMatch(filters))
        .project(SALES_LINE_PROJECTION)
        .toArray(),
      DistrbutorInvoice.collection
        .find(buildDistributorMatch(filters))
        .project(DISTRIBUTOR_LINE_PROJECTION)
        .toArray(),
      SalesInvoiceReturn.collection
        .find(buildSalesReturnMatch(filters))
        .project(RETURN_LINE_PROJECTION)
        .toArray(),
    ]);

    const salesLen = salesDocs.reduce(
      (n, d) => n + (d.SalesData?.length || 0),
      0,
    );
    const distLen = distributorDocs.reduce(
      (n, d) => n + (d.InvoiceData?.length || 0),
      0,
    );
    const returnLen = returnDocs.reduce(
      (n, d) => n + returnLinesOf(d).length,
      0,
    );
    const rows = new Array(salesLen + distLen + returnLen);
    let w = 0;

    for (let i = 0; i < salesDocs.length; i++) {
      const doc = salesDocs[i];
      const lines = doc.SalesData || [];
      for (let j = 0; j < lines.length; j++) {
        const line = lines[j];
        if (!line?.product) continue;
        const claimed = asNum(line.ClaimableSpecialTO);
        const unclaimed = asNum(line.UnClaimableSpecialTO);
        rows[w++] = {
          source: "sales",
          invoice: doc.SalesInvoice,
          date: doc.SalesInvoiceDate,
          storeId: doc.Store,
          locationId: doc.Location,
          clientId: doc.Client,
          distributorId: null,
          orderBookerId: doc.OrderBooker,
          productId: line.product,
          box: asNum(line.totalBox),
          carton: 0,
          unit: asNum(line.unit),
          grossAmount: asNum(line.TotalValueExclGst),
          discount: salesLineDiscount(line),
          gst: asNum(line.Gst),
          advanceTax: asNum(line.AdvanceTax),
          netAmount: asNum(line.netAmunt),
          diBypass: asNum(line.diBspass),
          rtOffer: asNum(line.RToffer),
          wtOffer: asNum(line.WToffer),
          rpDrive: asNum(line.RpDrive),
          wholesaleDeal: asNum(line.WHOLESALEDEAL),
          rtWholesale: asNum(line.RTWholeSale),
          subDisPromotion: asNum(line.SubDisTPromotion),
          tradeOffer: asNum(line.TradeOffer),
          hotzoneDrive: asNum(line.HOTZONEDRIVE),
          scheme: claimed + unclaimed + asNum(line.SpecialTO),
          specialDiscount: asNum(line.SPECIALDISCOUNT),
        };
      }
    }

    for (let i = 0; i < distributorDocs.length; i++) {
      const doc = distributorDocs[i];
      const lines = doc.InvoiceData || [];
      for (let j = 0; j < lines.length; j++) {
        const line = lines[j];
        if (!line?.product) continue;
        const special =
          line.specialdiscount === "NaN" ? 0 : asNum(line.specialdiscount);
        const claimed = asNum(line.ClaimableSpecialTO);
        const unclaimed = asNum(line.UnClaimableSpecialTO);
        rows[w++] = {
          source: "distributor",
          invoice: doc.DitributorInvoiceCode,
          date: doc.InvoiceDate,
          storeId: doc.Store,
          locationId: null,
          clientId: null,
          distributorId: doc.Distrbutor,
          orderBookerId: null,
          productId: line.product,
          box: asNum(line.DeliveredBox || line.totalBox),
          carton: asNum(line.carton),
          unit: asNum(line.unit),
          grossAmount: asNum(line.Amount || line.GrossAmount),
          discount: asNum(line.discount) + special,
          gst: asNum(line.Gst),
          advanceTax: 0,
          netAmount: asNum(line.netAmount || line.netAmunt),
          diBypass: 0,
          rtOffer: 0,
          wtOffer: 0,
          rpDrive: 0,
          wholesaleDeal: 0,
          rtWholesale: 0,
          subDisPromotion: 0,
          tradeOffer: 0,
          hotzoneDrive: 0,
          scheme: claimed + unclaimed + asNum(line.SpecialTO),
          specialDiscount: special,
        };
      }
    }

    // Sales returns as negative product lines (old salesReturnProductClientRows)
    for (let i = 0; i < returnDocs.length; i++) {
      const doc = returnDocs[i];
      const isDist = isDistributorReturn(doc);
      const lines = returnLinesOf(doc);
      for (let j = 0; j < lines.length; j++) {
        const line = lines[j];
        if (!line?.product) continue;
        const claimed = asNum(line.ClaimableSpecialTO);
        const unclaimed = asNum(line.UnClaimableSpecialTO);
        const specialTo = asNum(line.SpecialTO);
        const offers =
          asNum(line.diBspass) +
          asNum(line.RToffer) +
          asNum(line.WToffer) +
          asNum(line.RpDrive) +
          asNum(line.WHOLESALEDEAL) +
          asNum(line.RTWholeSale) +
          asNum(line.SubDisTPromotion) +
          asNum(line.TradeOffer) +
          asNum(line.HOTZONEDRIVE) +
          asNum(line.SPECIALDISCOUNT) +
          specialTo;
        rows[w++] = {
          source: "return",
          invoice: doc.SalesReturnNumber,
          date: doc.SalesInvoiceReturnDate,
          storeId: doc.Store,
          locationId: doc.Location,
          clientId: isDist ? null : doc.Client,
          distributorId: isDist ? doc.Client : null,
          orderBookerId: doc.OrderBooker,
          productId: line.product,
          box: neg(line.totalBox),
          carton: 0,
          unit: neg(line.unit),
          grossAmount: neg(line.TotalValueExclGst),
          discount: neg(offers),
          gst: neg(line.Gst),
          advanceTax: neg(line.AdvanceTax),
          netAmount: neg(line.netAmunt),
          diBypass: neg(line.diBspass),
          rtOffer: neg(line.RToffer),
          wtOffer: neg(line.WToffer),
          rpDrive: neg(line.RpDrive),
          wholesaleDeal: neg(line.WHOLESALEDEAL),
          rtWholesale: neg(line.RTWholeSale),
          subDisPromotion: neg(line.SubDisTPromotion),
          tradeOffer: neg(line.TradeOffer),
          hotzoneDrive: neg(line.HOTZONEDRIVE),
          scheme: neg(claimed + unclaimed + specialTo),
          specialDiscount: neg(line.SPECIALDISCOUNT),
        };
      }
    }

    rows.length = w;
    return rows;
  }
}
