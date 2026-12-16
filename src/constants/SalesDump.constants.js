/** Line type shown in the "Type" column. */
export const salesDumpType = {
  sale: "Sale",
  distributor: "Distributor",
  returned: "Return",
};

export const salesDumpDefaultLimit = 500;
export const salesDumpMaxLimit = 1000;

/** Rows read from Mongo and mapped per round trip while exporting. */
export const salesDumpExportBatch = 2000;

/** Masters (products, geo, names) are cached this long between requests. */
export const salesDumpMastersTtlMs = 60 * 1000;

/** Distributor users are limited to this store when their own store list is empty. */
export const salesDumpDistributorStoreId = "69589f74bed54ca7db54930c";

/** Product `mastercode` prefix length per level (vendor > category > brand > master sku). */
export const salesDumpCodeLength = {
  vendor: 2,
  category: 4,
  brand: 6,
  masterSku: 9,
};

/** Discount parts that add up to Total Discount (per row and in the totals). */
export const salesDumpDiscountKeys = [
  "diBspass",
  "rtOffer",
  "wtOffer",
  "rpDrive",
  "wholesaleDeal",
  "rtWholesale",
  "subDisTPromotion",
  "tradeOffer",
  "hotzoneDrive",
  "scheme",
  "specialDiscount",
  "tts",
];

/** Summed in the totals row. `gram` is intentionally absent (stays blank). */
export const salesDumpTotalKeys = [
  "salesBox",
  "totalBox",
  "box",
  "freeBox",
  "freeBoxValue",
  "salesCarton",
  "salesUnit",
  "kg",
  "grossAmount",
  "gst",
  "advanceTax",
  ...salesDumpDiscountKeys.filter((key) => key !== "tts"),
  "totalDiscount",
  "netAmount",
];

export const salesDumpExportFormat = {
  xlsx: "xlsx",
  csv: "csv",
  json: "json",
};

const text = (key, header) => ({ key, header });
const amount = (key, header) => ({ key, header, numeric: true });

/** Export columns, same order and labels as the report table. */
export const salesDumpColumns = [
  text("index", "#"),
  text("orderNumber", "Order Number"),
  text("orderDate", "Order Date"),
  text("salesInvoice", "Sales Invoice"),
  text("saleType", "Type"),
  text("salesInvoiceDate", "Sales Invoice Date"),
  text("salesFlowRef", "Sales Flow Ref"),
  text("vendorCode", "Vendor Code"),
  text("vendorName", "Vendor"),
  text("customer", "Customer"),
  text("city", "City"),
  text("zone", "Zone"),
  text("region", "Region"),
  text("orderBooker", "OrderBooker"),
  text("categoryCode", "Category Code"),
  text("categoryName", "Category"),
  text("brandCode", "Brand Code"),
  text("brandName", "Brand"),
  text("masterSkuCode", "Master Sku Code"),
  text("masterSkuName", "Master Sku"),
  text("productCode", "Product Code"),
  text("productSalesFlowRef", "Product Sales flow Ref"),
  text("productName", "Product Name"),
  amount("salesBox", "Sales Box"),
  amount("totalBox", "totalBox"),
  amount("box", "Box"),
  amount("freeBox", "Free Box"),
  amount("freeBoxValue", "Free Box Value"),
  amount("salesCarton", "Sales Carton"),
  amount("salesUnit", "Sales Unit"),
  amount("kg", "KG"),
  amount("gram", "GRAM"),
  amount("grossAmount", "Gross Amount"),
  amount("gst", "GST"),
  amount("advanceTax", "Advance Tax"),
  amount("diBspass", "diBspass"),
  amount("rtOffer", "RT Offer"),
  amount("wtOffer", "WT Offer"),
  amount("rpDrive", "Rp Drive"),
  amount("wholesaleDeal", "Wholesale Deal"),
  amount("rtWholesale", "RT Wholesale"),
  amount("subDisTPromotion", "Sub Dis T Promotion"),
  amount("tradeOffer", "Trade Offer"),
  amount("hotzoneDrive", "Hotzone Drive"),
  amount("scheme", "Scheme"),
  amount("specialDiscount", "Special Discount"),
  amount("totalDiscount", "Total Discount"),
  amount("netAmount", "Net Amount"),
];
