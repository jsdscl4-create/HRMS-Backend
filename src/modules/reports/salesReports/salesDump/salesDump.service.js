import {
  salesDumpDiscountKeys,
  salesDumpDistributorStoreId,
  salesDumpExportBatch,
  salesDumpTotalKeys,
  salesDumpType,
} from "../../../../constants/SalesDump.constants.js";
import { asNum, round2 } from "../../../../utils/number.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { createSalesDumpWriter } from "./salesDump.export.js";
import {
  allowedProductIds,
  clientIdsInCity,
  geoClientIds,
  getSalesDumpMasters,
  loadClients,
  resolveGeo,
  searchMatches,
  searchRegex,
} from "./salesDump.masters.js";
import { SalesDumpRepository } from "./salesDump.repository.js";

const repo = new SalesDumpRepository();

const text = (value) => String(value ?? "").trim();

const typeLabel = (type) =>
  type === salesDumpType.returned
    ? salesDumpType.returned
    : type === salesDumpType.distributor
      ? salesDumpType.distributor
      : salesDumpType.sale;

const intersect = (first, second) => {
  if (!first) return second;
  if (!second) return first;
  const keep = new Set(second);
  return first.filter((id) => keep.has(id));
};

/** Everything the pipeline needs, or `empty: true` when no line can possibly match. */
const buildSpec = async (filters, user, variant) => {
  const [masters, rules] = await Promise.all([
    getSalesDumpMasters(),
    repo.findUserRules(user?.userId),
  ]);

  // Distributor users only ever see their own department.
  const assignedStores = Array.isArray(filters.storeIds)
    ? filters.storeIds.map(String).filter(Boolean)
    : [];
  const distributorStores = rules.stores.length
    ? rules.stores
    : [salesDumpDistributorStoreId];
  const storeIds = rules.isDistributor
    ? assignedStores.length
      ? distributorStores.filter((id) => assignedStores.includes(String(id)))
      : distributorStores
    : filters.storeIds;

  const productIds = allowedProductIds(masters, filters);
  if (!productIds.length) return { empty: true, masters };

  const cityId = user?.City || rules.city;
  const cityClients = cityId ? await clientIdsInCity(cityId) : null;
  const clientIds = intersect(geoClientIds(masters, filters), cityClients);
  if (clientIds && !clientIds.length) return { empty: true, masters };

  let search = null;
  if (filters.search) {
    const matches = await searchMatches(masters, filters.search);
    search = {
      pattern: searchRegex(filters.search),
      productValues: oidList(matches.productIds),
      clientValues: oidList(matches.clientIds),
    };
  }

  return {
    empty: false,
    masters,
    startDate: filters.startDate,
    endDate: filters.endDate,
    storeIds: storeIds.map(text),
    withCost: Boolean(variant),
    storeValues: oidList(storeIds),
    productValues: oidList(productIds),
    productFilterActive: Boolean(
      filters.vendorCodes.length ||
        filters.categoryCodes.length ||
        filters.brandCodes.length ||
        filters.masterSkuCodes.length ||
        filters.skuIds.length,
    ),
    clientValues: clientIds ? oidList(clientIds) : null,
    search,
  };
};

/** Quantities and amounts of one line, before rounding. */
const figures = (line, product) => {
  const carton = asNum(line.carton);
  const pcsInBox = asNum(product.PcsinBox);
  const gram = asNum(product.GRAM);
  const boxInCarton = asNum(product.BoxinCarton) || 1;

  const tradeOffer = asNum(line.TradeOffer) || asNum(line.discount);
  const parts = {
    diBspass: asNum(line.diBspass),
    rtOffer: asNum(line.RToffer),
    wtOffer: asNum(line.WToffer),
    rpDrive: asNum(line.RpDrive),
    wholesaleDeal: asNum(line.WHOLESALEDEAL),
    rtWholesale: asNum(line.RTWholeSale),
    subDisTPromotion: asNum(line.SubDisTPromotion),
    tradeOffer,
    hotzoneDrive: asNum(line.HOTZONEDRIVE),
    scheme: asNum(line.SpecialTO),
    specialDiscount: asNum(line.SPECIALDISCOUNT),
    tts: asNum(line.TTS),
  };
  const totalDiscount = salesDumpDiscountKeys.reduce(
    (sum, key) => sum + parts[key],
    0,
  );
  const grossAmount = asNum(line.GrossAmount);
  const gst = asNum(line.Gst);
  const advanceTax = asNum(line.Advancetax);
  const freeBox = asNum(line.FreeBox);
  const rate = asNum(line.Rate);
  // Free goods value at line TPSale / Rate (scheme box free qty).
  const freeBoxValue = freeBox * rate;

  return {
    salesBox: carton,
    totalBox: asNum(line.totalBox1),
    box: asNum(line.box),
    freeBox,
    freeBoxValue,
    salesCarton: carton / boxInCarton,
    salesUnit: carton * pcsInBox,
    kg: (pcsInBox * carton * gram) / 1000,
    gram,
    grossAmount,
    gst,
    advanceTax,
    ...parts,
    totalDiscount,
    netAmount: grossAmount + gst + advanceTax - totalDiscount,
  };
};

/** Names, geo and order data for the lines of one batch. */
const batchContext = async (lines, masters) => {
  const [clients, orders] = await Promise.all([
    loadClients([...new Set(lines.map((line) => text(line.Client)))].filter(Boolean)),
    repo.findOrdersByDc(
      lines
        .filter((line) => line.SaleType === salesDumpType.distributor)
        .map((line) => line.DCNumber),
    ),
  ]);
  return { masters, clients, orders };
};

const toRow = (line, { masters, clients, orders }, index, variant, cost) => {
  const product = masters.products.get(text(line.Product)) || {};
  const mastercode = text(product.mastercode);
  const vendor = masters.vendors.get(mastercode.slice(0, 2));
  const category = masters.categories.get(mastercode.slice(0, 4));
  const brand = masters.brands.get(mastercode.slice(0, 6));
  const masterSku = masters.masterSkus.get(mastercode.slice(0, 9));
  const client = clients.get(text(line.Client));
  const { booker, zone, region, city } = resolveGeo(client, masters);
  const order = orders.get(text(line.DCNumber));
  const numbers = {
    ...figures(line, product),
    ...(variant ? variant.extra({ line, product, brand, cost }) : {}),
  };

  const row = {
    index,
    orderNumber: order?.orderNumber || "",
    orderDate: order?.orderDate || "",
    salesInvoice: text(line.SalesInvoice),
    saleType: typeLabel(line.SaleType),
    salesInvoiceDate: text(line.SalesInvoiceDate),
    salesFlowRef: text(line.SalesFlowRef),
    vendorCode: text(vendor?.code),
    vendorName: text(vendor?.VendorName),
    customer: client?.name || "",
    city: text(city?.CityName),
    zone: text(zone?.ZoneName),
    region: text(region?.RegionName),
    orderBooker: text(booker?.OrderBookerName),
    categoryCode: text(category?.mastercode),
    categoryName: text(category?.CategoryName),
    brandCode: text(brand?.mastercode),
    brandName: text(brand?.BrandName),
    masterSkuCode: text(masterSku?.mastercode),
    masterSkuName: text(masterSku?.MasterSkuName),
    productCode: text(product.code),
    productSalesFlowRef: text(product.salesFlowRef),
    productName: text(product.ProductName),
    dcNumber: text(line.DCNumber),
  };
  for (const [key, value] of Object.entries(numbers)) row[key] = round2(value);
  return { row, numbers };
};

const emptyTotals = (variant) => ({
  ...Object.fromEntries(
    [...salesDumpTotalKeys, ...(variant?.totalKeys || [])].map((key) => [
      key,
      0,
    ]),
  ),
  tts: 0,
});

/** Sums computed from mongo's grouped figures, per-product quantities included. */
const toTotals = (sums, byProduct, masters, variant, cost) => {
  const totals = emptyTotals(variant);
  if (!sums) return totals;

  const pick = (key) => asNum(sums[key]);
  const direct = [
    "salesBox",
    "totalBox",
    "box",
    "freeBox",
    "freeBoxValue",
    "grossAmount",
    "gst",
    "advanceTax",
    ...salesDumpDiscountKeys,
  ];
  for (const key of direct) totals[key] = pick(key);

  for (const entry of byProduct || []) {
    const product =
      masters.products.get(text(entry._id?.p ?? entry._id)) || {};
    const carton = asNum(entry.carton);
    const pcsInBox = asNum(product.PcsinBox);
    totals.salesCarton += carton / (asNum(product.BoxinCarton) || 1);
    totals.salesUnit += carton * pcsInBox;
    totals.kg += (pcsInBox * carton * asNum(product.GRAM)) / 1000;
  }

  if (variant) {
    Object.assign(totals, variant.totals({ sums, byProduct, masters, cost }));
  }

  totals.totalDiscount = salesDumpDiscountKeys.reduce(
    (sum, key) => sum + totals[key],
    0,
  );
  totals.netAmount =
    totals.grossAmount + totals.gst + totals.advanceTax - totals.totalDiscount;

  return Object.fromEntries(
    Object.entries(totals).map(([key, value]) => [key, round2(value)]),
  );
};

/**
 * Page query. `variant` plugs in extra columns / totals (Sales Dump With Cost);
 * without it this is the plain Sales Dump.
 */
export const runSalesDumpQuery = async (filters, user, variant = null) => {
  const { page, limit } = filters;
  const spec = await buildSpec(filters, user, variant);
  const cost = variant ? await variant.prepare(spec, filters) : null;
  const meta = variant ? variant.meta(cost) : {};
  if (spec.empty) {
    return {
      rows: [],
      total: 0,
      totals: emptyTotals(variant),
      page,
      limit,
      ...meta,
    };
  }

  const withTotals = page === 1 || Boolean(filters.includeTotals);
  const result = await repo.queryPage(spec, {
    skip: (page - 1) * limit,
    limit,
    withTotals,
  });

  const context = await batchContext(result.rows, spec.masters);
  const rows = result.rows.map(
    (line, offset) =>
      toRow(line, context, (page - 1) * limit + offset + 1, variant, cost).row,
  );

  return {
    rows,
    total: result.total,
    totals: withTotals
      ? toTotals(result.totals, result.byProduct, spec.masters, variant, cost)
      : null,
    page,
    limit,
    ...meta,
  };
};

export const salesDumpQueryService = (filters, user) =>
  runSalesDumpQuery(filters, user, null);

/** Streams every filtered line as xlsx / csv / json; memory stays flat whatever the size. */
export const runSalesDumpExport = async (filters, user, res, variant = null) => {
  const spec = await buildSpec(filters, user, variant);
  const cost = variant ? await variant.prepare(spec, filters) : null;
  const writer = createSalesDumpWriter(
    filters.format,
    res,
    variant?.writer || {},
  );
  const sums = Object.fromEntries(
    [...salesDumpTotalKeys, ...(variant?.totalKeys || [])].map((key) => [
      key,
      0,
    ]),
  );
  sums.tts = 0;
  let count = 0;

  const flush = async (lines) => {
    const context = await batchContext(lines, spec.masters);
    const rows = lines.map((line) => {
      count += 1;
      const { row, numbers } = toRow(line, context, count, variant, cost);
      for (const key of Object.keys(sums)) sums[key] += numbers[key] || 0;
      return row;
    });
    await writer.write(rows);
  };

  if (!spec.empty) {
    let batch = [];
    for await (const line of repo.cursor(spec, salesDumpExportBatch)) {
      batch.push(line);
      if (batch.length >= salesDumpExportBatch) {
        await flush(batch);
        batch = [];
      }
    }
    if (batch.length) await flush(batch);
  }

  const totals = Object.fromEntries(
    Object.entries(sums).map(([key, value]) => [key, round2(value)]),
  );
  const blanks = Object.fromEntries(
    (variant?.blankTotals || []).map((key) => [key, ""]),
  );
  await writer.end({
    total: count,
    totals,
    totalsRow: { productCode: "TOTAL", ...totals, gram: "", ...blanks },
  });
};

export const salesDumpExportService = (filters, user, res) =>
  runSalesDumpExport(filters, user, res, null);

/** Lightweight dropdown masters for the filter page (one round trip). */
export const salesDumpLookupsService = async () => {
  const masters = await getSalesDumpMasters();
  const option = (doc, label, code) => ({
    value: text(doc._id),
    label,
    ...(code !== undefined ? { code } : {}),
  });
  const byLabel = (a, b) => a.label.localeCompare(b.label);

  const zones = masters.zoneList.map((zone) => ({
    ...option(zone, text(zone.ZoneName)),
    regionId: text(zone.Region),
  }));
  const regions = masters.regionList.map((region) => ({
    ...option(region, text(region.RegionName)),
    zoneId: text(region.Zone),
  }));
  const orderBookers = masters.orderBookerList.map((booker) => {
    const geo = resolveGeo({ OrderBooker: booker._id }, masters);
    return {
      ...option(booker, text(booker.OrderBookerName)),
      zoneId: text(geo.zone?._id),
      regionId: text(geo.region?._id),
    };
  });

  return {
    zones: zones.sort(byLabel),
    regions: regions.sort(byLabel),
    orderBookers: orderBookers.sort(byLabel),
    vendors: masters.vendorList
      .map((doc) => option(doc, `${text(doc.VendorName)} ${text(doc.code)}`, text(doc.code)))
      .sort(byLabel),
    categories: masters.categoryList
      .map((doc) =>
        option(doc, `${text(doc.CategoryName)} ${text(doc.mastercode)}`, text(doc.mastercode)),
      )
      .sort(byLabel),
    brands: masters.brandList
      .map((doc) =>
        option(doc, `${text(doc.BrandName)} ${text(doc.mastercode)}`, text(doc.mastercode)),
      )
      .sort(byLabel),
    masterSkus: masters.masterSkuList
      .map((doc) =>
        option(doc, `${text(doc.MasterSkuName)} ${text(doc.mastercode)}`, text(doc.mastercode)),
      )
      .sort(byLabel),
    skus: masters.productList
      .map((doc) => {
        const base = [text(doc.code) || text(doc.mastercode), text(doc.ProductName)]
          .filter(Boolean)
          .join(" ");
        const salesFlowRef = text(doc.salesFlowRef);
        const label = salesFlowRef
          ? base
            ? `${base} · ${salesFlowRef}`
            : salesFlowRef
          : base || text(doc._id);
        return option(doc, label, text(doc.mastercode));
      })
      .sort(byLabel),
  };
};
