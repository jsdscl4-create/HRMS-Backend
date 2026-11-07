import mongoose from "mongoose";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { toObjectId } from "../../../../utils/objectId.js";

/**
 * Match string or ObjectId ids. Queries go through the native collection,
 * so operators stay intact and Mongoose does not recast them.
 */
const idEq = (field, value) => {
  const text = String(value || "").trim();
  if (!text) return null;
  const objectId = toObjectId(text);
  return { [field]: objectId ? { $in: [text, objectId] } : text };
};

const asNum = (value) => {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : 0;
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
      .find({ _id: { $in: [...ids.values()] } }, { projection })
      .toArray();
  } catch {
    docs = [];
  }
  return new Map(docs.map((doc) => [String(doc._id), doc]));
};

const attachDimensions = async (rows) => {
  const db = mongoose.connection.db;
  const oid = oidCache();

  for (const row of rows) {
    for (const { idKey } of DIMENSIONS) row[idKey] = oid(row[idKey]);
  }

  await Promise.all(
    DIMENSIONS.map(async ({ idKey, docKey, collection, projection }) => {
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
const attachDistributorGeography = async (rows) => {
  const db = mongoose.connection.db;
  const oid = oidCache();
  const cityIds = new Map();
  const zoneIds = new Map();
  const regionIds = new Map();
  const bookerIds = new Map();

  for (const row of rows) {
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
    if (bookerId) {
      bookerIds.set(String(bookerId), bookerId);
      if (!row.orderBookerId) row.orderBookerId = bookerId;
    }
  }

  const [cities, zones, regions, bookers] = await Promise.all([
    loadByIds(db, "cities", cityIds, { CityName: 1, Region: 1 }),
    loadByIds(db, "zones", zoneIds, { ZoneName: 1, Region: 1 }),
    loadByIds(db, "regions", regionIds, { RegionName: 1 }),
    loadByIds(db, "ditributor-orderbookers", bookerIds, {
      OrderBookerName: 1,
      name: 1,
    }),
  ]);

  for (const row of rows) {
    if (row.cityId) row.cityDoc = cities.get(String(row.cityId));
    if (row.zoneId) row.zoneDoc = zones.get(String(row.zoneId));
    if (row.regionId) row.regionDoc = regions.get(String(row.regionId));
    if (row.orderBookerId && !row.orderBookerDoc) {
      row.orderBookerDoc = bookers.get(String(row.orderBookerId));
    }
  }
};

const buildSalesMatch = ({ startDate, endDate, store, location }) => {
  const match = {
    SalesInvoiceDate: {
      $gte: String(startDate),
      $lte: String(endDate),
    },
    PostStatus: true,
  };
  Object.assign(match, idEq("Store", store), idEq("Location", location));
  return match;
};

const buildDistributorMatch = ({ startDate, endDate, store }) => {
  const match = {
    InvoiceDate: {
      $gte: String(startDate),
      $lte: String(endDate),
    },
  };
  Object.assign(match, idEq("Store", store));
  return match;
};

const SALES_PROJECTION = {
  SalesInvoice: 1,
  SalesInvoiceDate: 1,
  Store: 1,
  Location: 1,
  Client: 1,
  OrderBooker: 1,
  SalesFlowRef: 1,
  TTS: 1,
  TotalAmount: 1,
  "SalesData.totalBox": 1,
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

const DISTRIBUTOR_PROJECTION = {
  DitributorInvoiceCode: 1,
  InvoiceDate: 1,
  Store: 1,
  Distrbutor: 1,
  LessAdvanceDis: 1,
  TotalAmount: 1,
  AddAmount: 1,
  LessAmount: 1,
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
    for (const id of qtyByProduct.keys()) {
      if (ids.has(id)) continue;
      const objectId = toObjectId(id);
      if (objectId) ids.set(id, objectId);
    }
  }
  if (!ids.size) return new Map();

  const docs = await mongoose.connection.db
    .collection("products")
    .find(
      { _id: { $in: [...ids.values()] } },
      { projection: { TPPurchase: 1, OpeningRate: 1, PurchaseDiscountPer: 1 } },
    )
    .toArray();

  const rates = new Map();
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
  }
  return rates;
};

const applyCost = (rows, rates) => {
  for (const row of rows) {
    let cost = 0;
    for (const [id, qty] of row.qtyByProduct) {
      cost += qty * (rates.get(id) || 0);
    }
    row.cost = cost;
    delete row.qtyByProduct;
  }
};

const sumSalesLines = (lines) => {
  let totalBox = 0;
  let gst = 0;
  let grossAmount = 0;
  let netAmount = 0;
  let advanceTax = 0;
  let discount = 0;
  let specialTo = 0;
  let specialDiscount = 0;
  let claimedScheme = 0;
  let unclaimedScheme = 0;
  let marketingExpense = 0;
  const qtyByProduct = new Map();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const diBspass = asNum(line.diBspass);
    const rToffer = asNum(line.RToffer);
    const wToffer = asNum(line.WToffer);
    const rpDrive = asNum(line.RpDrive);
    const wholesaleDeal = asNum(line.WHOLESALEDEAL);
    const rtWholeSale = asNum(line.RTWholeSale);
    const subDist = asNum(line.SubDisTPromotion);
    const tradeOffer = asNum(line.TradeOffer);
    const hotZone = asNum(line.HOTZONEDRIVE);
    const special = asNum(line.SPECIALDISCOUNT);
    const specialToLine = asNum(line.SpecialTO);
    const claimed = asNum(line.ClaimableSpecialTO);
    const unclaimed = asNum(line.UnClaimableSpecialTO);
    const offers =
      rToffer +
      wToffer +
      rpDrive +
      wholesaleDeal +
      rtWholeSale +
      subDist +
      tradeOffer +
      hotZone +
      special +
      specialToLine +
      claimed +
      unclaimed;

    totalBox += asNum(line.totalBox);
    gst += asNum(line.Gst);
    grossAmount += asNum(line.TotalValueExclGst);
    netAmount += asNum(line.netAmunt);
    advanceTax += asNum(line.AdvanceTax);
    discount += diBspass + offers - claimed - unclaimed;
    specialTo += specialToLine;
    specialDiscount += special;
    claimedScheme += claimed;
    unclaimedScheme += unclaimed;
    marketingExpense += offers;
    addQty(qtyByProduct, line.product, line.totalBox);
  }

  return {
    totalBox,
    gst,
    grossAmount,
    netAmount,
    advanceTax,
    discount,
    specialTo,
    specialDiscount,
    claimedScheme,
    unclaimedScheme,
    marketingExpense,
    qtyByProduct,
  };
};

export class SaleInvoiceSummaryRepository {
  /** Posted sales invoices — one row per invoice, summed without $unwind. */
  async findSalesInvoiceRows(filters) {
    const docs = await SalesInvoice.collection
      .find(buildSalesMatch(filters))
      .project(SALES_PROJECTION)
      .toArray();

    const rows = new Array(docs.length);
    for (let i = 0; i < docs.length; i++) {
      const doc = docs[i];
      rows[i] = {
        source: "sales",
        invoice: doc.SalesInvoice,
        date: doc.SalesInvoiceDate,
        storeId: doc.Store,
        locationId: doc.Location,
        clientId: doc.Client,
        orderBookerId: doc.OrderBooker,
        salesFlowRef: doc.SalesFlowRef || "",
        tts: asNum(doc.TTS),
        totalAmount: asNum(doc.TotalAmount),
        addFreightAmount: 0,
        lessFreightAmount: 0,
        cost: 0,
        ...sumSalesLines(doc.SalesData || []),
      };
    }
    applyCost(rows, await loadCostRates(rows.map((row) => row.qtyByProduct)));
    return rows;
  }

  /** Distributor invoices — same row shape, no line unwind in Mongo. */
  async findDistributorInvoiceRows(filters) {
    const docs = await DistrbutorInvoice.collection
      .find(buildDistributorMatch(filters))
      .project(DISTRIBUTOR_PROJECTION)
      .toArray();

    const rows = new Array(docs.length);
    for (let i = 0; i < docs.length; i++) {
      const doc = docs[i];
      const lines = doc.InvoiceData || [];
      let totalBox = 0;
      let gst = 0;
      let grossAmount = 0;
      let netAmount = 0;
      let discount = 0;
      let specialTo = 0;
      let specialDiscount = 0;
      let claimedScheme = 0;
      let unclaimedScheme = 0;
      let marketingExpense = 0;
      const qtyByProduct = new Map();

      for (let j = 0; j < lines.length; j++) {
        const line = lines[j];
        const special =
          line.specialdiscount === "NaN" ? 0 : asNum(line.specialdiscount);
        const specialToLine = asNum(line.SpecialTO);
        const claimed = asNum(line.ClaimableSpecialTO);
        const unclaimed = asNum(line.UnClaimableSpecialTO);
        totalBox += asNum(line.DeliveredBox);
        gst += asNum(line.Gst);
        grossAmount += asNum(line.Amount);
        netAmount += asNum(line.netAmount);
        discount += asNum(line.discount);
        specialTo += specialToLine;
        specialDiscount += special;
        claimedScheme += claimed;
        unclaimedScheme += unclaimed;
        marketingExpense += asNum(line.Amount) * 0.02;
        addQty(qtyByProduct, line.product, line.DeliveredBox);
      }

      rows[i] = {
        source: "distributor",
        invoice: doc.DitributorInvoiceCode,
        date: doc.InvoiceDate,
        storeId: doc.Store,
        locationId: null,
        clientId: null,
        distributorId: doc.Distrbutor,
        orderBookerId: null,
        salesFlowRef: "",
        tts: asNum(doc.LessAdvanceDis),
        totalAmount: asNum(doc.TotalAmount),
        addFreightAmount: asNum(doc.AddAmount),
        lessFreightAmount: asNum(doc.LessAmount),
        totalBox,
        gst,
        grossAmount,
        netAmount,
        advanceTax: 0,
        discount,
        specialTo,
        specialDiscount,
        claimedScheme,
        unclaimedScheme,
        cost: 0,
        marketingExpense,
        qtyByProduct,
      };
    }
    applyCost(rows, await loadCostRates(rows.map((row) => row.qtyByProduct)));
    return rows;
  }

  async attachDimensions(rows) {
    if (!rows.length) return rows;
    await attachDimensions(rows);
    await attachDistributorGeography(rows);
    return rows;
  }

  async attachProducts(rows) {
    if (!rows.length) return rows;
    await attachProducts(rows);
    return rows;
  }

  /** One row per invoice line — used by productWise / productAndClientWise. */
  async findProductLineRows(filters) {
    const [salesDocs, distributorDocs] = await Promise.all([
      SalesInvoice.collection
        .find(buildSalesMatch(filters))
        .project(SALES_PROJECTION)
        .toArray(),
      DistrbutorInvoice.collection
        .find(buildDistributorMatch(filters))
        .project(DISTRIBUTOR_PROJECTION)
        .toArray(),
    ]);

    const rows = [];

    for (let i = 0; i < salesDocs.length; i++) {
      const doc = salesDocs[i];
      const lines = doc.SalesData || [];
      for (let j = 0; j < lines.length; j++) {
        const line = lines[j];
        if (!line?.product) continue;
        const claimed = asNum(line.ClaimableSpecialTO);
        const unclaimed = asNum(line.UnClaimableSpecialTO);
        rows.push({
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
        });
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
        rows.push({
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
          // Product Wise card/breakup use specialdiscount only (old report).
          specialDiscount: special,
        });
      }
    }

    return rows;
  }
}
