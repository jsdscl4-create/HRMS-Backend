import {
  salesDumpCodeLength,
  salesDumpMastersTtlMs,
} from "../../../../constants/SalesDump.constants.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { cityMatchValues } from "../../../../utils/userCityScope.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { DistributorZsm } from "../../../setups/distributorSetups/distributorZsm/distributorZsm.model.js";
import { City } from "../../../setups/distributorSetups/city/city.model.js";
import { Region } from "../../../setups/distributorSetups/region/region.model.js";
import { Zone } from "../../../setups/distributorSetups/zone/zone.model.js";
import { Brand } from "../../../setups/productSetup/brand/brand.model.js";
import { Category } from "../../../setups/productSetup/category/category.model.js";
import { MasterSku } from "../../../setups/productSetup/masterSku/masterSku.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { Vendor } from "../../../setups/productSetup/vendor/vendor.model.js";

const text = (value) => String(value ?? "").trim();

const idOf = (value) => text(value?._id ?? value);

const mapBy = (docs, key) =>
  new Map(docs.map((doc) => [text(doc[key]), doc]).filter(([id]) => id));

const read = (model, projection, filter = {}) =>
  model.collection.find(filter, { projection }).toArray();

/**
 * Order Booker → ZSM → Zone, with the booker's own region as fallback, then
 * the zone's / city's region. This is the exact order the legacy report used.
 */
export const resolveGeo = (client, masters) => {
  const booker = masters.orderBookers.get(idOf(client?.OrderBooker));
  const zsm = masters.zsms.get(idOf(booker?.ZSM));
  const bookerRegion = masters.regions.get(idOf(booker?.Region));
  const city = masters.cities.get(idOf(client?.City));
  const zone =
    masters.zones.get(
      idOf(zsm?.Zone) || idOf(booker?.Zone) || idOf(client?.Zone),
    ) || masters.zones.get(idOf(bookerRegion?.Zone));
  const region =
    masters.regions.get(idOf(zone?.Region)) ||
    masters.regions.get(idOf(city?.Region)) ||
    bookerRegion;
  return { booker, zone, region, city };
};

/** Customers that carry any geo field, plus every distributor (the only ones a geo filter can match). */
const loadGeoClients = async (masters) => {
  const hasGeo = (field) => ({ [field]: { $exists: true, $nin: [null, ""] } });
  const projection = { OrderBooker: 1, City: 1, Zone: 1 };
  const [customers, distributors] = await Promise.all([
    read(Customer, projection, {
      $or: [hasGeo("OrderBooker"), hasGeo("City"), hasGeo("Zone")],
    }),
    read(Distributor, projection),
  ]);
  return [...customers, ...distributors].map((client) => {
    const { booker, zone, region } = resolveGeo(client, masters);
    return {
      id: text(client._id),
      cityId: idOf(client.City),
      bookerId: text(booker?._id),
      zoneId: text(zone?._id),
      regionId: text(region?._id),
    };
  });
};

const loadMasters = async () => {
  const [
    products,
    vendors,
    categories,
    brands,
    masterSkus,
    zones,
    regions,
    cities,
    orderBookers,
    zsms,
  ] = await Promise.all([
    read(Sku, {
      code: 1,
      ProductName: 1,
      salesFlowRef: 1,
      mastercode: 1,
      PcsinBox: 1,
      BoxinCarton: 1,
      GRAM: 1,
      PurchaseDiscountPer: 1,
      DiscountPercentage: 1,
      DiscountPersentage: 1,
    }),
    read(Vendor, { code: 1, VendorName: 1 }),
    read(Category, { mastercode: 1, CategoryName: 1 }),
    read(Brand, {
      mastercode: 1,
      BrandName: 1,
      MarketingExpence: 1,
      MarketingExpense: 1,
    }),
    read(MasterSku, { mastercode: 1, MasterSkuName: 1 }),
    read(Zone, { ZoneName: 1, Region: 1 }),
    read(Region, { RegionName: 1, Zone: 1 }),
    read(City, { CityName: 1, Region: 1 }),
    read(DistributorOrderBooker, { OrderBookerName: 1, ZSM: 1, Zone: 1, Region: 1 }),
    read(DistributorZsm, { Zone: 1 }),
  ]);

  const masters = {
    products: mapBy(products, "_id"),
    vendors: mapBy(vendors, "code"),
    categories: mapBy(categories, "mastercode"),
    brands: mapBy(brands, "mastercode"),
    masterSkus: mapBy(masterSkus, "mastercode"),
    zones: mapBy(zones, "_id"),
    regions: mapBy(regions, "_id"),
    cities: mapBy(cities, "_id"),
    orderBookers: mapBy(orderBookers, "_id"),
    zsms: mapBy(zsms, "_id"),
    productList: products,
    vendorList: vendors,
    categoryList: categories,
    brandList: brands,
    masterSkuList: masterSkus,
    zoneList: zones,
    regionList: regions,
    orderBookerList: orderBookers,
  };
  masters.geoClients = await loadGeoClients(masters);
  return masters;
};

let cache = null;
let cacheAt = 0;
let pending = null;

/** Masters rarely change, so one load serves every request for a short while. */
export const getSalesDumpMasters = async () => {
  if (cache && Date.now() - cacheAt < salesDumpMastersTtlMs) return cache;
  if (!pending) {
    pending = loadMasters()
      .then((masters) => {
        cache = masters;
        cacheAt = Date.now();
        return masters;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
};

const codeOf = (product, length) =>
  text(product.mastercode).slice(0, length);

/**
 * Product ids that pass the product filters (AND between groups, OR inside a
 * group; an empty group means "all"). Products that do not exist are not here,
 * which is what drops their lines from the report.
 */
export const allowedProductIds = (masters, filters) => {
  const sets = {
    vendor: new Set(filters.vendorCodes),
    category: new Set(filters.categoryCodes),
    brand: new Set(filters.brandCodes),
    masterSku: new Set(filters.masterSkuCodes),
    sku: new Set(filters.skuIds),
  };
  const ids = [];
  for (const [id, product] of masters.products) {
    if (
      sets.vendor.size &&
      !sets.vendor.has(codeOf(product, salesDumpCodeLength.vendor))
    )
      continue;
    if (
      sets.category.size &&
      !sets.category.has(codeOf(product, salesDumpCodeLength.category))
    )
      continue;
    if (
      sets.brand.size &&
      !sets.brand.has(codeOf(product, salesDumpCodeLength.brand))
    )
      continue;
    if (
      sets.masterSku.size &&
      !sets.masterSku.has(codeOf(product, salesDumpCodeLength.masterSku))
    )
      continue;
    if (sets.sku.size && !sets.sku.has(id)) continue;
    ids.push(id);
  }
  return ids;
};

/** Clients whose zone / region / order booker pass the geo filters, or null when none is chosen. */
export const geoClientIds = (masters, filters) => {
  const zones = new Set(filters.zoneIds);
  const regions = new Set(filters.regionIds);
  const bookers = new Set(filters.orderBookerIds);
  if (!zones.size && !regions.size && !bookers.size) return null;
  return masters.geoClients
    .filter(
      (client) =>
        (!zones.size || zones.has(client.zoneId)) &&
        (!regions.size || regions.has(client.regionId)) &&
        (!bookers.size || bookers.has(client.bookerId)),
    )
    .map((client) => client.id);
};

/** Ids of customers and distributors living in `cityId`. */
export const clientIdsInCity = async (cityId) => {
  const values = await cityMatchValues(cityId);
  if (!values.length) return [];
  const filter = { City: { $in: values } };
  const [customers, distributors] = await Promise.all([
    read(Customer, { _id: 1 }, filter),
    read(Distributor, { _id: 1 }, filter),
  ]);
  return [...customers, ...distributors].map((doc) => text(doc._id));
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const searchRegex = (search) => escapeRegex(text(search));

/** Product ids and client ids whose name / code contains the search text. */
export const searchMatches = async (masters, search) => {
  const needle = text(search).toLowerCase();
  const productIds = [];
  for (const [id, product] of masters.products) {
    if (
      text(product.ProductName).toLowerCase().includes(needle) ||
      text(product.code).toLowerCase().includes(needle)
    ) {
      productIds.push(id);
    }
  }
  const pattern = { $regex: searchRegex(search), $options: "i" };
  const [customers, distributors] = await Promise.all([
    read(Customer, { _id: 1 }, { CutomerName: pattern }),
    read(Distributor, { _id: 1 }, { DistrbutorName: pattern }),
  ]);
  return {
    productIds,
    clientIds: [...customers, ...distributors].map((doc) => text(doc._id)),
  };
};

/** Customer / distributor docs by id, for the rows of one page. */
export const loadClients = async (ids) => {
  const values = oidList(ids);
  if (!values.length) return new Map();
  const [customers, distributors] = await Promise.all([
    read(Customer, { CutomerName: 1, OrderBooker: 1, City: 1, Zone: 1 }, {
      _id: { $in: values },
    }),
    read(Distributor, { DistrbutorName: 1, OrderBooker: 1, City: 1, Zone: 1 }, {
      _id: { $in: values },
    }),
  ]);
  const clients = new Map();
  for (const doc of customers) {
    clients.set(text(doc._id), { ...doc, name: text(doc.CutomerName) });
  }
  for (const doc of distributors) {
    const id = text(doc._id);
    const known = clients.get(id);
    clients.set(id, {
      ...doc,
      name: known?.name || text(doc.DistrbutorName),
    });
  }
  return clients;
};
