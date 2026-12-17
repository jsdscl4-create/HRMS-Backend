import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import StockModal from "../model/stock.model.js";
import { Sku } from "../modules/setups/productSetup/sku/sku.model.js";
import { Location } from "../modules/setups/userSetups/location/location.model.js";
import { Store } from "../modules/setups/userSetups/store/store.model.js";
import { idOf, toObjectId } from "./objectId.js";

const idOrString = (value) => {
  const text = idOf(value);
  if (!text) return [];
  const objectId = toObjectId(text);
  return objectId ? [text, objectId] : [text];
};

const money = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const qtyOf = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
};

/**
 * Stock shortage / missing balance — API returns `details` array.
 */
export class StockError extends AppError {
  constructor(message, details = []) {
    super(HTTP_STATUS.BAD_REQUEST, message, { details });
    this.name = "StockError";
  }
}

const requireKey = (entry, index) => {
  const productId = idOf(entry?.ProductName || entry?.Product);
  const storeId = idOf(entry?.Store);
  const locationId = idOf(entry?.Location);
  if (!productId || !storeId || !locationId) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Stock entry ${index + 1}: ProductName, Location and Store are required`,
    );
  }
  return {
    productId,
    storeId,
    locationId,
    productOid: toObjectId(productId),
    storeOid: toObjectId(storeId),
    locationOid: toObjectId(locationId),
  };
};

/** Match TotalProduct row for ProductName(+Product) + Store + Location (legacy string/ObjectId). */
export const balanceKeyFilter = ({ ProductName, Product, Store, Location }) => {
  const productId = idOf(ProductName || Product);
  const stores = idOrString(Store);
  const locations = idOrString(Location);
  if (!productId || !stores.length || !locations.length) return null;

  const productKeys = idOrString(productId);
  // Legacy rows: ProductName = product _id string; newer: Product ObjectId (+ name in ProductName).
  const or = [
    { ProductName: { $in: productKeys } },
    { Product: { $in: productKeys } },
  ];

  return {
    Store: { $in: stores },
    Location: { $in: locations },
    $or: or,
  };
};

/** Other balances for the same product (debug / clearer shortage errors). */
const findProductBalances = async (productId, session) => {
  const productKeys = idOrString(productId);
  if (!productKeys.length) return [];
  return StockModal.collection
    .find(
      {
        $or: [
          { ProductName: { $in: productKeys } },
          { Product: { $in: productKeys } },
        ],
        TotalQuantity: { $gt: 0 },
      },
      {
        projection: {
          Store: 1,
          Location: 1,
          TotalQuantity: 1,
          Product: 1,
          ProductName: 1,
        },
        ...sessionOpts(session),
      },
    )
    .limit(10)
    .toArray();
};

const sessionOpts = (session) => (session ? { session } : {});

const nameMapOf = async (Model, ids, pick, session) => {
  const oids = [...ids].map((id) => toObjectId(id)).filter(Boolean);
  if (!oids.length) return new Map();
  // native collection: no sanitizeFilter / populate needed for a plain lookup
  const docs = await Model.collection
    .find({ _id: { $in: oids } }, sessionOpts(session))
    .toArray();
  return new Map(docs.map((doc) => [String(doc._id), pick(doc)]));
};

const productLabel = (sku) => {
  const name = String(sku?.ProductName ?? "").trim();
  const ref = String(sku?.salesFlowRef ?? "").trim();
  if (name && ref) return `${name} (${ref})`;
  return name || ref;
};

/**
 * Stock errors carry ids; add readable names next to them
 * (productName / storeName / locationName) so users never see raw ids.
 * Ids are kept for callers that still need them.
 */
const withDisplayNames = async (details = [], session) => {
  const productIds = new Set();
  const storeIds = new Set();
  const locationIds = new Set();
  for (const row of details) {
    if (row.product) productIds.add(String(row.product));
    if (row.store) storeIds.add(String(row.store));
    if (row.location) locationIds.add(String(row.location));
    for (const balance of row.balances || []) {
      if (balance.store) storeIds.add(String(balance.store));
      if (balance.location) locationIds.add(String(balance.location));
    }
  }

  try {
    const [products, stores, locations] = await Promise.all([
      nameMapOf(Sku, productIds, productLabel, session),
      nameMapOf(Store, storeIds, (doc) => doc.StoreName, session),
      nameMapOf(Location, locationIds, (doc) => doc.LocationName, session),
    ]);

    return details.map((row) => ({
      ...row,
      productName: products.get(String(row.product)) || undefined,
      storeName: stores.get(String(row.store)) || undefined,
      locationName: locations.get(String(row.location)) || undefined,
      ...(row.balances
        ? {
            balances: row.balances.map((balance) => ({
              ...balance,
              storeName: stores.get(String(balance.store)) || undefined,
              locationName:
                locations.get(String(balance.location)) || undefined,
            })),
          }
        : {}),
    }));
  } catch {
    // names are a nicety — never hide the real stock error because of them
    return details;
  }
};

/**
 * IN: increase qty + amount on the existing TotalProduct row (same match as
 * reduceStock / balanceKeyFilter). Strict Product+Store+Location ObjectId
 * upsert was creating a 2nd row when legacy stock used string Store/Location
 * or ProductName-only keys — SI unpost looked like a "new" TotalProduct.
 * entries: [{ ProductName, Location, Store, quantity, amount, avgRate?, Product? }]
 */
export const addStock = async (entries = [], options = {}) => {
  const session = options.session;
  const list = Array.isArray(entries) ? entries : [];
  const keys = [];

  for (let index = 0; index < list.length; index += 1) {
    const entry = list[index];
    const quantity = qtyOf(entry.quantity);
    const amount = money(entry.amount);
    if (quantity <= 0 && amount === 0) continue;

    const { productId, storeId, locationId, storeOid, locationOid, productOid } =
      requireKey(entry, index);
    if (!storeOid || !locationOid || !productOid) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `Stock entry ${index + 1}: invalid ProductName, Location or Store id`,
      );
    }

    const filter = balanceKeyFilter({
      ProductName: productId,
      Product: entry.Product || productOid,
      Store: storeId,
      Location: locationId,
    });
    const existing = filter
      ? await StockModal.collection.findOne(filter, sessionOpts(session))
      : null;

    const avgRate = money(entry.avgRate);
    keys.push({
      ProductName: productId,
      Product: productOid,
      Store: storeOid,
      Location: locationOid,
    });

    if (existing?._id) {
      // Same row post reduced — restore here; repair legacy identity fields.
      await StockModal.collection.updateOne(
        { _id: existing._id },
        {
          $inc: {
            TotalQuantity: quantity,
            Amount: amount,
          },
          $set: {
            ProductName: productId,
            Product: productOid,
            Store: existing.Store ?? storeOid,
            Location: existing.Location ?? locationOid,
          },
        },
        sessionOpts(session),
      );
      continue;
    }

    await StockModal.collection.insertOne(
      {
        ProductName: productId,
        Product: productOid,
        Store: storeOid,
        Location: locationOid,
        TotalQuantity: quantity,
        Amount: amount,
        AvgRate: avgRate,
      },
      sessionOpts(session),
    );
  }

  await recalculateAvgRate(keys, { session });
  return { ok: true, updated: keys.length };
};

/**
 * OUT: decrease qty + amount with atomic TotalQuantity >= qty guard.
 * entries: [{ ProductName, Location, Store, quantity, amount? }]
 * If amount omitted, uses qty * current AvgRate.
 */
export const reduceStock = async (entries = [], options = {}) => {
  const session = options.session;
  const list = Array.isArray(entries) ? entries : [];
  const details = [];
  const keys = [];

  for (let index = 0; index < list.length; index += 1) {
    const entry = list[index];
    const quantity = qtyOf(entry.quantity);
    if (quantity <= 0) continue;

    const { productId, storeId, locationId } = requireKey(entry, index);
    const filter = balanceKeyFilter({
      ProductName: productId,
      Product: entry.Product,
      Store: storeId,
      Location: locationId,
    });

    const existing = filter
      ? await StockModal.collection.findOne(filter, sessionOpts(session))
      : null;
    const available = money(existing?.TotalQuantity);

    if (!existing) {
      const balances = await findProductBalances(productId, session);
      details.push({
        product: productId,
        available: 0,
        required: quantity,
        reason: "No stock for this product in the selected store and location",
        store: storeId,
        location: locationId,
        // Stock often exists under another Store/Location — surface it.
        balances: balances.map((row) => ({
          store: idOf(row.Store),
          location: idOf(row.Location),
          available: money(row.TotalQuantity),
        })),
      });
      continue;
    }

    if (available < quantity) {
      details.push({
        product: productId,
        available,
        required: quantity,
        reason: "Insufficient stock",
      });
      continue;
    }

    let amount = entry.amount;
    if (amount == null || amount === "") {
      amount = quantity * money(existing.AvgRate);
    } else {
      amount = money(amount);
    }

    const result = await StockModal.collection.updateOne(
      {
        ...filter,
        TotalQuantity: { $gte: quantity },
      },
      {
        $inc: {
          TotalQuantity: -quantity,
          Amount: -amount,
        },
      },
      sessionOpts(session),
    );

    if (!result.matchedCount) {
      details.push({
        product: productId,
        available,
        required: quantity,
        reason: "Insufficient stock",
      });
      continue;
    }

    keys.push({
      ProductName: productId,
      Product: existing.Product || productId,
      Store: storeId,
      Location: locationId,
    });
  }

  if (details.length) {
    throw new StockError(
      "Insufficient stock",
      await withDisplayNames(details, session),
    );
  }

  await recalculateAvgRate(keys, { session });
  return { ok: true, updated: keys.length };
};

/**
 * AvgRate = Amount / TotalQuantity (0 if qty <= 0). Clamps Amount >= 0.
 */
export const recalculateAvgRate = async (keys = [], options = {}) => {
  const session = options.session;
  const list = Array.isArray(keys) ? keys : [];
  const seen = new Set();

  for (const key of list) {
    const filter = balanceKeyFilter(key);
    if (!filter) continue;
    const token = JSON.stringify(filter);
    if (seen.has(token)) continue;
    seen.add(token);

    const doc = await StockModal.collection.findOne(
      filter,
      sessionOpts(session),
    );
    if (!doc?._id) continue;

    const qty = money(doc.TotalQuantity);
    let amount = money(doc.Amount);
    if (amount < 0) amount = 0;
    if (qty <= 0) {
      await StockModal.collection.updateOne(
        { _id: doc._id },
        { $set: { TotalQuantity: Math.max(qty, 0), Amount: 0, AvgRate: 0 } },
        sessionOpts(session),
      );
      continue;
    }

    const avgRate = amount / qty;
    await StockModal.collection.updateOne(
      { _id: doc._id },
      { $set: { Amount: amount, AvgRate: avgRate } },
      sessionOpts(session),
    );
  }
};

export default {
  addStock,
  reduceStock,
  recalculateAvgRate,
  StockError,
  balanceKeyFilter,
};
