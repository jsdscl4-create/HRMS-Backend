import { idOf, toObjectId } from "./objectId.js";

const idOrString = (value) => {
  const text = idOf(value);
  if (!text) return [];
  const objectId = toObjectId(text);
  return objectId ? [text, objectId] : [text];
};

// selected product se packing fetch
export const getProductPacking = (product) => {
  const boxInCtn = Number(product?.BoxinCarton); // 1 carton me kitne box
  const pcsInBox = Number(product?.PcsinBox); // 1 box me kitne piece
  const packing = {
    boxInCtn: Number.isFinite(boxInCtn) && boxInCtn > 0 ? boxInCtn : 0,
    pcsInBox: Number.isFinite(pcsInBox) && pcsInBox > 0 ? pcsInBox : 0,
  };
  console.log("[getProductPacking]", {
    productId: idOf(product),
    ProductName: product?.ProductName,
    rawBoxinCarton: product?.BoxinCarton,
    rawPcsinBox: product?.PcsinBox,
    ...packing,
  });
  return packing;
};

export const hasValidPacking = (product) => {
  const { boxInCtn } = getProductPacking(product);
  console.log("[hasValidPacking]", {
    productId: idOf(product),
    ProductName: product?.ProductName,
    boxInCtn,
  });
  return boxInCtn > 0;
};

// RcData ctn/box analyze karke TOTAL BOX nikaalo
// totalBoxes = (ctn × boxInCtn) + box
// SalesInvoice: agar totalBox diya ho aur ctn/box 0 hon to totalBox use hoga
export const calcTotalBoxes = (row, product) => {
  const { boxInCtn, pcsInBox } = getProductPacking(product);
  // RC: ctn/box — Purchase Invoice: carton/box
  const ctn = Number(row?.ctn ?? row?.carton) || 0;
  const box = Number(row?.box) || 0;

  const boxesFromCtn = ctn * boxInCtn;
  let totalBoxes = boxesFromCtn + box;
  const explicitTotal = Number(row?.totalBox) || 0;
  if (totalBoxes <= 0 && explicitTotal > 0) {
    totalBoxes = explicitTotal;
  }

  const result = {
    boxInCtn,
    pcsInBox,
    ctn,
    box,
    boxesFromCtn,
    totalBoxes,
  };
  console.log("[calcTotalBoxes]", {
    productId: idOf(product),
    ProductName: product?.ProductName,
    formula: "(ctn * boxInCtn) + box | totalBox",
    ...result,
  });
  return result;
};

export const toStockQty = (row, product) => calcTotalBoxes(row, product).totalBoxes;

export const productRate = (product) => {
  const rate = Number(product?.TPPurchase ?? product?.OpeningRate ?? 0);
  return Number.isFinite(rate) ? rate : 0;
};

export const weightedAvgRate = (oldQty, oldRate, qty, rate) => {
  const prevQty = Number(oldQty) || 0;
  const prevRate = Number(oldRate) || 0;
  const addQty = Number(qty) || 0;
  const addRate = Number(rate) || 0;
  const newQty = prevQty + addQty;
  if (newQty === 0) return 0;
  return (prevQty * prevRate + addQty * addRate) / newQty;
};

/** Posted RC statuses across legacy + new app (bool, "true", "invoice", Posted, …). */
export const isRcPosted = (status) => {
  if (status === true || status === 1) return true;
  const text = String(status ?? "")
    .trim()
    .toLowerCase();
  return (
    text === "true" ||
    text === "1" ||
    text === "post" ||
    text === "posted" ||
    text === "invoice"
  );
};

/**
 * Total stock (totalproducts):
 * - Product field (ObjectId ya string)
 * - ProductName field (legacy DB me yahan product _id pada hota hai, naam nahi)
 * Store/Location bhi string ya ObjectId ho sakte hain.
 */
export const findStockByProductOrName = async (StockModel, filter, session) => {
  const stores = idOrString(filter?.Store);
  const locations = idOrString(filter?.Location);
  const productId = idOf(filter?.Product || filter?.product);
  const name = String(
    filter?.ProductName || filter?.product?.ProductName || "",
  ).trim();

  if (!stores.length || !locations.length) return null;

  const or = [];
  if (productId) {
    or.push({ Product: { $in: idOrString(productId) } });
    or.push({ ProductName: productId });
  }
  if (name && name !== productId) {
    or.push({ ProductName: name });
  }
  if (!or.length) return null;

  const query = {
    Store: { $in: stores },
    Location: { $in: locations },
    $or: or,
  };
  const options = session ? { session } : {};
  // native collection: Store/Location/ProductName legacy strings hain, schema ObjectId cast unhein skip kar deta
  return StockModel.collection.findOne(query, options);
};

/**
 * Keep TotalProduct.Product / ProductName canonical.
 * Legacy + rest of app: ProductName stores product _id (string), not display name.
 */
const stockIdentityPatch = (product) => {
  const productId = idOf(product);
  return {
    Product: product?._id || productId || undefined,
    ProductName: productId,
  };
};

// stock se boxes minus — stock na ho ya kam ho to null
export const buildStockDecrement = ({ row, product, existing }) => {
  const { totalBoxes } = calcTotalBoxes(row, product);
  if (!existing) {
    return { ok: false, reason: "missing", totalBoxes };
  }
  const oldQty = Number(existing.TotalQuantity) || 0;
  if (oldQty < totalBoxes) {
    return { ok: false, reason: "insufficient", totalBoxes, oldQty };
  }
  const newQty = oldQty - totalBoxes;
  const avgRate = Number(existing.AvgRate) || 0;
  return {
    ok: true,
    totalBoxes,
    oldQty,
    newQty,
    _id: existing._id,
    data: {
      TotalQuantity: newQty,
      AvgRate: avgRate,
      Amount: newQty * avgRate,
      // Repair legacy rows (Product missing / ProductName=ObjectId).
      ...stockIdentityPatch(product),
    },
  };
};

// TotalQuantity = totalBoxes
export const buildStockUpsert = ({ row, product, Store, Location, existing }) => {
  const { totalBoxes } = calcTotalBoxes(row, product);
  const rate = productRate(product);

  if (!existing) {
    const created = {
      create: true,
      qty: totalBoxes,
      data: {
        ...stockIdentityPatch(product),
        Store,
        Location,
        TotalQuantity: totalBoxes,
        AvgRate: rate,
        Amount: totalBoxes * rate,
      },
    };
    console.log("[buildStockUpsert] create", {
      productId: idOf(product),
      addBoxes: totalBoxes,
      TotalQuantity: created.data.TotalQuantity,
      AvgRate: rate,
      Amount: created.data.Amount,
    });
    return created;
  }

  const oldQty = Number(existing.TotalQuantity) || 0;
  const newQty = oldQty + totalBoxes;
  const newAvg = weightedAvgRate(oldQty, existing.AvgRate, totalBoxes, rate);

  const updated = {
    create: false,
    qty: totalBoxes,
    _id: existing._id,
    data: {
      TotalQuantity: newQty,
      AvgRate: newAvg,
      Amount: newQty * newAvg,
      // Repair legacy Product / ProductName so remaining screens see this row.
      ...stockIdentityPatch(product),
    },
  };
  console.log("[buildStockUpsert] update", {
    productId: idOf(product),
    stockId: String(existing._id),
    oldQty,
    addBoxes: totalBoxes,
    newQty,
    AvgRate: newAvg,
    Amount: updated.data.Amount,
  });
  return updated;
};
