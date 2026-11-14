import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { idOf } from "../../../../utils/objectId.js";
import { TotalProductRepository } from "./totalProduct.repository.js";

const totalProductRepository = new TotalProductRepository();

const safeNum = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const mapRow = (row) => {
  const product =
    row?.Product && typeof row.Product === "object" ? row.Product : null;
  const store = row?.Store && typeof row.Store === "object" ? row.Store : null;
  const location =
    row?.Location && typeof row.Location === "object" ? row.Location : null;

  // Return stored ledger values as-is (legacy All Stock sums Amount from DB).
  return {
    _id: row._id,
    ProductName: row.ProductName,
    Product: product?._id || row.Product,
    Location: location?._id || row.Location,
    Store: store?._id || row.Store,
    TotalQuantity: safeNum(row.TotalQuantity),
    AvgRate: safeNum(row.AvgRate),
    Amount: safeNum(row.Amount),
    product: product
      ? {
          _id: product._id,
          ProductName: product.ProductName || "",
          code: product.code || "",
          mastercode: product.mastercode || "",
          // Keep raw packing — FE must not invent BoxinCarton=1 (inflates carton vs legacy)
          BoxinCarton: safeNum(product.BoxinCarton),
          PcsinBox: safeNum(product.PcsinBox),
          salesFlowRef: product.salesFlowRef || "",
          CodeRef: product.CodeRef || "",
        }
      : null,
    store: store
      ? {
          _id: store._id,
          StoreName: store.StoreName || "",
          code: store.code || "",
        }
      : null,
    location: location
      ? {
          _id: location._id,
          LocationName: location.LocationName || "",
          code: location.code || "",
        }
      : null,
    productId:
      idOf(product) || idOf(row.Product) || String(row.ProductName || ""),
  };
};

export const totalProductListService = async () => {
  const rows = await totalProductRepository.findAll();
  return rows.map(mapRow);
};

/**
 * Legacy AllProductByStore(req.params.Store):
 * StoreArray = Store.split(",") ; filter = length ? { Store: { $in } } : {}
 */
export const totalProductByStoreService = async (storeIdsCsv = "") => {
  const storeIds = String(storeIdsCsv || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  // empty list → all balances (same as legacy filter {})
  const rows = await totalProductRepository.findByStoreIds(storeIds);
  return rows.map(mapRow);
};

/** Admin correction only — sets AvgRate and recomputes Amount = qty * rate. */
export const totalProductUpdateRateService = async (data) => {
  const { totalProductId, AvgRate } = data || {};
  if (!totalProductId) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.totalProductIdRequired);
  }
  const record = await totalProductRepository.findById(totalProductId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.totalProductNotFound);
  }
  const rate = Number(AvgRate);
  if (!Number.isFinite(rate) || rate < 0) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.totalProductRateInvalid);
  }
  const qty = safeNum(record.TotalQuantity);
  const amount = qty > 0 ? qty * rate : 0;
  const updated = await totalProductRepository.updateRateById(totalProductId, {
    AvgRate: rate,
    Amount: amount,
  });
  return mapRow(updated);
};
