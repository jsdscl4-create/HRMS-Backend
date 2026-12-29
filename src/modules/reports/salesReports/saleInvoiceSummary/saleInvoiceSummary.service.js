import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { idOf } from "../../../../utils/objectId.js";
import { SaleInvoiceSummaryRepository } from "./saleInvoiceSummary.repository.js";

const repo = new SaleInvoiceSummaryRepository();

const emptyTotals = () => ({
  totalBox: 0,
  carton: 0,
  box: 0,
  grossAmount: 0,
  discount: 0,
  specialTo: 0,
  claimedScheme: 0,
  unclaimedScheme: 0,
  specialDiscount: 0,
  gst: 0,
  advanceTax: 0,
  tts: 0,
  addFreightAmount: 0,
  lessFreightAmount: 0,
  cost: 0,
  marketingExpense: 0,
  totalAmount: 0,
  netAmount: 0,
  invoiceCount: 0,
  lineCount: 0,
});

const sumMoney = (rows, key) => {
  let total = 0;
  for (let i = 0; i < rows.length; i++) total += rows[i][key] || 0;
  return money(total);
};

const clientNameOf = (row) => {
  if (row.clientDoc?.CutomerName) return row.clientDoc.CutomerName;
  if (row.distributorDoc?.DistrbutorName) return row.distributorDoc.DistrbutorName;
  if (row.distributorDoc?.DistributorName) {
    return row.distributorDoc.DistributorName;
  }
  if (row.distributorDoc?.name) return row.distributorDoc.name;
  return "";
};

const clientCodeOf = (row) =>
  row.clientDoc?.code ||
  row.distributorDoc?.DistrbutorSystemCode ||
  row.distributorDoc?.code ||
  "";

const clientSalesFlowOf = (row) => row.clientDoc?.SalesFlowRef || "";

/** Nearest rupee, including negative return amounts. */
const roundRupee = (value) => {
  const amount = money(value);
  return amount < 0 ? -Math.round(-amount) : Math.round(amount);
};

/**
 * Old popup Total column.
 * Gross − discount − GST − TTS + add freight − less freight.
 * Invoice Wise Without Calculation keeps the stored header total.
 */
const columnTotal = (row) =>
  money(
    money(row.grossAmount) -
      money(row.discount) -
      money(row.gst) -
      money(row.tts) +
      money(row.addFreightAmount) -
      money(row.lessFreightAmount),
  );

const geoName = (row) => ({
  city: row.cityDoc?.CityName || "",
  zone: row.zoneDoc?.ZoneName || "",
  region: row.regionDoc?.RegionName || "",
});

const mapInvoiceRow = (row, index, summary) => {
  const clientName = clientNameOf(row);
  const { city, zone, region } = geoName(row);
  // Distributor / return: keep stored total (return = negated net, old ProductAmount).
  // Invoice-wise sales: Gross − discount − GST − TTS ± freight (old popup Total).
  const totalAmount =
    summary === "invoiceWiseWithGst" ||
    row.source === "distributor" ||
    row.source === "return"
      ? money(row.totalAmount)
      : columnTotal(row);
  return {
    index: index + 1,
    source: row.source || "sales",
    date: row.date || "",
    invoice: row.invoice || "",
    clientId: idOf(row.clientId || row.distributorId),
    clientName,
    clientCode: clientCodeOf(row),
    clientSalesFlowRef: clientSalesFlowOf(row),
    ntn: row.clientDoc?.NTN || "",
    stn: row.clientDoc?.STN || "",
    city,
    zone,
    region,
    salesFlowRef: row.salesFlowRef || "",
    orderBookerId: idOf(row.orderBookerId),
    orderBookerName:
      row.orderBookerDoc?.OrderBookerName ||
      row.orderBookerDoc?.name ||
      "",
    orderBookerCode:
      row.orderBookerDoc?.code ||
      row.orderBookerDoc?.OrderBookerCode ||
      "",
    locationId: idOf(row.locationId),
    locationName: row.locationDoc?.LocationName || "",
    storeId: idOf(row.storeId),
    storeName: row.storeDoc?.StoreName || "",
    storeCode: row.storeDoc?.code || "",
    totalBox: money(row.totalBox),
    grossAmount: money(row.grossAmount),
    discount: money(row.discount),
    specialTo: money(row.specialTo),
    claimedScheme: money(row.claimedScheme),
    unclaimedScheme: money(row.unclaimedScheme),
    specialDiscount: money(row.specialDiscount),
    gst: money(row.gst),
    advanceTax: money(row.advanceTax),
    tts: money(row.tts),
    addFreightAmount: money(row.addFreightAmount),
    lessFreightAmount: money(row.lessFreightAmount),
    cost: money(row.cost),
    marketingExpense: money(row.marketingExpense),
    totalAmount,
    netAmount: money(row.netAmount),
    invoiceCount: 1,
  };
};

const DISCOUNT_BREAKUP_KEYS = [
  "diBypass",
  "rtOffer",
  "wtOffer",
  "rpDrive",
  "wholesaleDeal",
  "rtWholesale",
  "subDisPromotion",
  "tradeOffer",
  "hotzoneDrive",
  "scheme",
  "specialDiscount",
];

const mapProductLineRow = (row, index) => {
  const product = row.productDoc || {};
  return {
    index: index + 1,
    source: row.source || "sales",
    date: row.date || "",
    invoice: row.invoice || "",
    clientId: idOf(row.clientId || row.distributorId),
    clientName: clientNameOf(row),
    clientCode: clientCodeOf(row),
    productId: idOf(row.productId),
    productCode: product.code || "",
    productName: product.ProductName || product.name || "",
    brandName: row.brandName || "",
    categoryName: row.categoryName || "",
    salesFlowRef: product.salesFlowRef || "",
    storeId: idOf(row.storeId),
    storeName: row.storeDoc?.StoreName || "",
    box: money(row.box),
    carton: money(row.carton),
    kg: money(row.kg),
    cost: money(row.cost),
    totalBox: money(row.box),
    grossAmount: money(row.grossAmount),
    discount: money(row.discount),
    gst: money(row.gst),
    advanceTax: money(row.advanceTax),
    netAmount: money(row.netAmount),
    totalAmount: money(row.netAmount),
    diBypass: money(row.diBypass),
    rtOffer: money(row.rtOffer),
    wtOffer: money(row.wtOffer),
    rpDrive: money(row.rpDrive),
    wholesaleDeal: money(row.wholesaleDeal),
    rtWholesale: money(row.rtWholesale),
    subDisPromotion: money(row.subDisPromotion),
    tradeOffer: money(row.tradeOffer),
    hotzoneDrive: money(row.hotzoneDrive),
    scheme: money(row.scheme),
    specialDiscount: money(row.specialDiscount),
  };
};

const accumulateNumeric = (target, source, keys) => {
  for (const key of keys) {
    target[key] = money(money(target[key]) + money(source[key]));
  }
};

const PRODUCT_NUMERIC = [
  "box",
  "carton",
  "kg",
  "cost",
  "totalBox",
  "grossAmount",
  "discount",
  "gst",
  "advanceTax",
  "netAmount",
  "totalAmount",
  ...DISCOUNT_BREAKUP_KEYS,
];

const emptyDiscountBreakup = () =>
  DISCOUNT_BREAKUP_KEYS.reduce((acc, key) => {
    acc[key] = 0;
    return acc;
  }, {});

const groupProductRows = (rows, summary) => {
  const map = new Map();
  for (const row of rows) {
    const productKey = String(row.productId || row.productCode || row.productName);
    const clientKey = String(row.clientId || row.clientName || "");
    const key =
      summary === "productAndClientWise"
        ? `${clientKey}::${productKey}`
        : productKey;

    const current = map.get(key) || {
      ...row,
      box: 0,
      carton: 0,
      kg: 0,
      cost: 0,
      totalBox: 0,
      grossAmount: 0,
      discount: 0,
      gst: 0,
      advanceTax: 0,
      netAmount: 0,
      totalAmount: 0,
      ...emptyDiscountBreakup(),
      clientName: summary === "productWise" ? "" : row.clientName,
      clientCode: summary === "productWise" ? "" : row.clientCode,
      clientId: summary === "productWise" ? "" : row.clientId,
    };

    if (summary === "productAndClientWise") {
      current.clientName = current.clientName || row.clientName;
      current.clientCode = current.clientCode || row.clientCode;
    }
    current.brandName = current.brandName || row.brandName;
    current.categoryName = current.categoryName || row.categoryName;
    current.productCode = current.productCode || row.productCode;
    current.productName = current.productName || row.productName;

    accumulateNumeric(current, row, PRODUCT_NUMERIC);
    map.set(key, current);
  }

  return [...map.values()]
    .sort((a, b) => {
      const clientCmp = String(a.clientName).localeCompare(String(b.clientName));
      if (clientCmp) return clientCmp;
      return String(a.productCode || a.productName).localeCompare(
        String(b.productCode || b.productName),
      );
    })
    .map((row, index) => ({ ...row, index: index + 1 }));
};

const groupRows = (rows, summary) => {
  if (
    summary === "invoiceWise" ||
    summary === "invoiceWiseWithGst" ||
    summary === "regionAndCityWise" ||
    !rows.length
  ) {
    return rows;
  }

  if (summary === "customerWise" || summary === "customerWiseNew") {
    const map = new Map();
    for (const row of rows) {
      const key = String(row.clientId || row.clientName || row.invoice);
      const current = map.get(key) || {
        ...row,
        invoice: "",
        salesFlowRef: "",
        date: row.date,
        totalBox: 0,
        grossAmount: 0,
        discount: 0,
        specialTo: 0,
        claimedScheme: 0,
        unclaimedScheme: 0,
        specialDiscount: 0,
        gst: 0,
        advanceTax: 0,
        tts: 0,
        addFreightAmount: 0,
        lessFreightAmount: 0,
        cost: 0,
        marketingExpense: 0,
        totalAmount: 0,
        netAmount: 0,
        invoiceCount: 0,
      };
      current.totalBox = money(current.totalBox + row.totalBox);
      current.grossAmount = money(current.grossAmount + row.grossAmount);
      current.discount = money(current.discount + row.discount);
      current.specialTo = money(current.specialTo + row.specialTo);
      current.claimedScheme = money(current.claimedScheme + row.claimedScheme);
      current.unclaimedScheme = money(
        current.unclaimedScheme + row.unclaimedScheme,
      );
      current.specialDiscount = money(
        current.specialDiscount + row.specialDiscount,
      );
      current.gst = money(current.gst + row.gst);
      current.advanceTax = money(current.advanceTax + row.advanceTax);
      current.tts = money(current.tts + row.tts);
      current.addFreightAmount = money(
        current.addFreightAmount + row.addFreightAmount,
      );
      current.lessFreightAmount = money(
        current.lessFreightAmount + row.lessFreightAmount,
      );
      current.cost = money(current.cost + row.cost);
      current.marketingExpense = money(
        current.marketingExpense + row.marketingExpense,
      );
      current.totalAmount = money(current.totalAmount + row.totalAmount);
      current.netAmount = money(current.netAmount + row.netAmount);
      current.invoiceCount += 1;
      map.set(key, current);
    }
    return [...map.values()].map((row, index) => ({ ...row, index: index + 1 }));
  }

  if (summary === "orderBookerWise") {
    const map = new Map();
    for (const row of rows) {
      const key = String(row.orderBookerId || row.orderBookerName || "none");
      const current = map.get(key) || {
        ...row,
        invoice: "",
        clientName: "",
        clientCode: "",
        salesFlowRef: "",
        orderBookerName: row.orderBookerName || "",
        orderBookerCode: row.orderBookerCode || "",
        totalBox: 0,
        grossAmount: 0,
        discount: 0,
        specialTo: 0,
        claimedScheme: 0,
        unclaimedScheme: 0,
        specialDiscount: 0,
        gst: 0,
        advanceTax: 0,
        tts: 0,
        addFreightAmount: 0,
        lessFreightAmount: 0,
        cost: 0,
        marketingExpense: 0,
        totalAmount: 0,
        netAmount: 0,
        invoiceCount: 0,
      };
      current.orderBookerName = current.orderBookerName || row.orderBookerName;
      current.orderBookerCode = current.orderBookerCode || row.orderBookerCode;
      current.totalBox = money(current.totalBox + row.totalBox);
      current.grossAmount = money(current.grossAmount + row.grossAmount);
      current.discount = money(current.discount + row.discount);
      current.specialTo = money(current.specialTo + row.specialTo);
      current.claimedScheme = money(current.claimedScheme + row.claimedScheme);
      current.unclaimedScheme = money(
        current.unclaimedScheme + row.unclaimedScheme,
      );
      current.specialDiscount = money(
        current.specialDiscount + row.specialDiscount,
      );
      current.gst = money(current.gst + row.gst);
      current.advanceTax = money(current.advanceTax + row.advanceTax);
      current.tts = money(current.tts + row.tts);
      current.addFreightAmount = money(
        current.addFreightAmount + row.addFreightAmount,
      );
      current.lessFreightAmount = money(
        current.lessFreightAmount + row.lessFreightAmount,
      );
      current.cost = money(current.cost + row.cost);
      current.marketingExpense = money(
        current.marketingExpense + row.marketingExpense,
      );
      current.totalAmount = money(current.totalAmount + row.totalAmount);
      current.netAmount = money(current.netAmount + row.netAmount);
      current.invoiceCount += 1;
      map.set(key, current);
    }
    return [...map.values()]
      .sort((a, b) =>
        String(a.orderBookerName || "").localeCompare(
          String(b.orderBookerName || ""),
        ),
      )
      .map((row, index) => ({ ...row, index: index + 1 }));
  }

  return rows;
};

const buildInvoiceSummary = async (filters, summary, meta) => {
  // One parallel fetch: sales + distributor, shared cost rates, no SalesData over wire.
  const merged = await repo.findInvoiceRows(filters);
  if (!merged.length) {
    return {
      hasData: false,
      message: "No sales invoice data found for the selected filters.",
      meta,
      rows: [],
      totals: emptyTotals(),
    };
  }

  await repo.attachDimensions(merged, summary);
  const mapped = merged
    .sort(
      (a, b) =>
        String(a.date).localeCompare(String(b.date)) ||
        String(a.invoice).localeCompare(String(b.invoice)),
    )
    .map((row, index) => mapInvoiceRow(row, index, summary));

  const rows = groupRows(mapped, summary);

  return {
    hasData: true,
    meta,
    rows,
    totals: {
      totalBox: sumMoney(rows, "totalBox"),
      carton: sumMoney(rows, "carton"),
      box: sumMoney(rows, "box"),
      grossAmount: sumMoney(rows, "grossAmount"),
      discount: sumMoney(rows, "discount"),
      specialTo: sumMoney(rows, "specialTo"),
      claimedScheme: sumMoney(rows, "claimedScheme"),
      unclaimedScheme: sumMoney(rows, "unclaimedScheme"),
      specialDiscount: sumMoney(rows, "specialDiscount"),
      gst: sumMoney(rows, "gst"),
      advanceTax: sumMoney(rows, "advanceTax"),
      tts: sumMoney(rows, "tts"),
      addFreightAmount: sumMoney(rows, "addFreightAmount"),
      lessFreightAmount: sumMoney(rows, "lessFreightAmount"),
      cost: sumMoney(rows, "cost"),
      marketingExpense: sumMoney(rows, "marketingExpense"),
      totalAmount: sumMoney(rows, "totalAmount"),
      netAmount: sumMoney(rows, "netAmount"),
      invoiceCount: mapped.length,
      lineCount: rows.length,
    },
  };
};

const buildProductSummary = async (filters, summary, meta) => {
  const lineRows = await repo.findProductLineRows(filters);
  if (!lineRows.length) {
    return {
      hasData: false,
      message: "No sales invoice data found for the selected filters.",
      meta,
      rows: [],
      totals: emptyTotals(),
    };
  }

  // Only hydrate masters this summary actually shows (skip geo/booker/location).
  await Promise.all([
    repo.attachDimensions(lineRows, summary),
    repo.attachProducts(lineRows),
  ]);

  const mapped = lineRows.map((row, index) => mapProductLineRow(row, index));
  const rows = groupProductRows(mapped, summary).map((row) => ({
    ...row,
    netAmount: roundRupee(row.netAmount),
    totalAmount: roundRupee(row.netAmount),
  }));
  const discountBreakup = emptyDiscountBreakup();
  for (const key of DISCOUNT_BREAKUP_KEYS) {
    discountBreakup[key] = sumMoney(rows, key);
  }

  // Product Wise card totals match old report: Total Discount = breakup sum
  // (not raw line.discount, which double-counts vs Special Discount).
  const discount = money(
    DISCOUNT_BREAKUP_KEYS.reduce(
      (sum, key) => sum + money(discountBreakup[key]),
      0,
    ),
  );
  const grossAmount = sumMoney(rows, "grossAmount");
  // Product & Client rows show Net Amount, so the footer follows those rupee rows.
  // Product Wise card keeps Gross − Discount, rounded to the nearest rupee.
  const netAmount =
    summary === "productAndClientWise"
      ? sumMoney(rows, "netAmount")
      : roundRupee(grossAmount - discount);

  return {
    hasData: true,
    meta,
    rows,
    totals: {
      ...emptyTotals(),
      box: sumMoney(rows, "box"),
      carton: sumMoney(rows, "carton"),
      kg: sumMoney(rows, "kg"),
      cost: sumMoney(rows, "cost"),
      totalBox: sumMoney(rows, "box"),
      grossAmount,
      discount,
      gst: sumMoney(rows, "gst"),
      advanceTax: sumMoney(rows, "advanceTax"),
      netAmount,
      totalAmount: netAmount,
      invoiceCount: lineRows.length,
      lineCount: rows.length,
      productCount: rows.length,
      discountBreakup,
    },
  };
};

export const saleInvoiceSummaryService = async (body = {}) => {
  const { startDate, endDate, store, storeIds, location, summary } = body;

  const filters = {
    startDate,
    endDate,
    store,
    storeIds: Array.isArray(storeIds) ? storeIds : undefined,
    location: location || undefined,
  };

  const meta = {
    companyName: "Pearl Dynamics",
    reportTitle: labels.salesInvoiceSummaryReport || labels.salesInvoiceSummary,
    generatedAt: new Date().toISOString(),
    startDate,
    endDate,
    store: store || "all",
    location: location || "all",
    summary,
  };

  if (summary === "productWise" || summary === "productAndClientWise") {
    return buildProductSummary(filters, summary, meta);
  }

  return buildInvoiceSummary(filters, summary, meta);
};
