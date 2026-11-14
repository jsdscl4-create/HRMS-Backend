import { Vendor } from "../../../setups/productSetup/vendor/vendor.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { Location } from "../../../setups/userSetups/location/location.model.js";
import StockModal from "../../../../model/stock.model.js";
import { idOf, toObjectId } from "../../../../utils/objectId.js";

const safeNum = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const idsEqual = (a, b) => String(a ?? "") === String(b ?? "");

const storeIdVariants = (storeIds = []) => {
  const variants = [];
  const seen = new Set();
  storeIds.forEach((raw) => {
    const text = idOf(raw) || String(raw || "").trim();
    if (!text || seen.has(text)) return;
    seen.add(text);
    variants.push(text);
    const oid = toObjectId(text);
    if (oid) variants.push(oid);
  });
  return variants;
};

/**
 * Exact legacy src1 AllStock.jsx footer/row math:
 *   productItem = product.find(p => p._id == item.ProductName)
 *   boxInCarton = productItem?.BoxinCarton || 1
 *   cartons = Math.floor(TotalQuantity / boxInCarton)
 *   boxes = Math.round((TotalQuantity / boxInCarton % 1) * boxInCarton)
 */
const splitCartonBoxes = (totalQuantity, productItem) => {
  const qty = safeNum(totalQuantity);
  const boxInCarton = safeNum(productItem?.BoxinCarton) || 1;
  const cartons = Math.floor(qty / boxInCarton);
  const fractionalPart = qty / boxInCarton;
  const boxes = Math.round((fractionalPart % 1) * boxInCarton);
  return {
    carton: Number.isFinite(cartons) ? cartons : 0,
    boxes: Number.isFinite(boxes) ? boxes : 0,
  };
};

export const allStockReportService = async ({ stores } = {}) => {
  const storeIds = String(stores || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const stockFilter = storeIds.length
    ? { Store: { $in: storeIdVariants(storeIds) } }
    : {};

  // Legacy: GET /TotalProduct (+ optional store filter) — raw balances
  // Products: ALL docs (incl soft-deleted) so BoxinCarton matches old /product join
  const [stockRows, products, storesList, locations, vendors] = await Promise.all([
    StockModal.find(stockFilter).lean(),
    Sku.find({})
      .select("_id ProductName mastercode code BoxinCarton salesFlowRef CodeRef")
      .lean(),
    Store.find({}).select("_id StoreName code").lean(),
    Location.find({}).select("_id LocationName code").lean(),
    Vendor.find({}).select("_id code VendorName").lean(),
  ]);

  const productById = new Map(
    products.map((p) => [String(p._id), p]),
  );
  const storeById = new Map(
    storesList.map((s) => [String(s._id), s]),
  );
  const locationById = new Map(
    locations.map((l) => [String(l._id), l]),
  );
  const vendorByCode = new Map(
    vendors.map((v) => [String(v.code || "").trim(), v]),
  );

  const rows = stockRows.map((item, index) => {
    // Legacy: product.find((p) => p._id == item.ProductName)
    const productItem =
      productById.get(String(item.ProductName ?? "")) ||
      products.find((p) => idsEqual(p._id, item.ProductName)) ||
      null;

    const store =
      storeById.get(String(item.Store ?? "")) ||
      storeById.get(idOf(item.Store)) ||
      null;
    const location =
      locationById.get(String(item.Location ?? "")) ||
      locationById.get(idOf(item.Location)) ||
      null;

    const mastercode = String(productItem?.mastercode || "");
    const vendor = mastercode
      ? vendorByCode.get(mastercode.slice(0, 2))
      : null;

    const totalBoxes = safeNum(item.TotalQuantity);
    const avgRate = safeNum(item.AvgRate);
    const amount = safeNum(item.Amount);
    const { carton, boxes } = splitCartonBoxes(totalBoxes, productItem);

    return {
      _id: item._id,
      index: index + 1,
      vendor: vendor?.VendorName || "",
      department: store?.StoreName || "",
      location: location?.LocationName || "",
      productCode: productItem?.mastercode || productItem?.code || "",
      product: productItem?.ProductName || "",
      salesFlowRef: productItem?.salesFlowRef || productItem?.CodeRef || "",
      carton,
      boxes,
      avgRate,
      amount,
      totalBoxes,
      ProductName: item.ProductName,
      Store: item.Store,
      Location: item.Location,
      TotalQuantity: totalBoxes,
      AvgRate: avgRate,
      Amount: amount,
    };
  });

  // Exact legacy footer reduce
  const totals = rows.reduce(
    (acc, row) => {
      acc.carton += row.carton;
      acc.boxes += row.boxes;
      acc.amount += row.amount;
      acc.totalBoxes += row.totalBoxes;
      return acc;
    },
    { carton: 0, boxes: 0, amount: 0, totalBoxes: 0 },
  );

  return { rows, totals };
};
