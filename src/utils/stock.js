// selected product se packing fetch
export const getProductPacking = (product) => {
  const boxInCtn = Number(product?.BoxinCarton); // 1 carton me kitne box
  const pcsInBox = Number(product?.PcsinBox); // 1 box me kitne piece
  const packing = {
    boxInCtn: Number.isFinite(boxInCtn) && boxInCtn > 0 ? boxInCtn : 0,
    pcsInBox: Number.isFinite(pcsInBox) && pcsInBox > 0 ? pcsInBox : 0,
  };
  console.log("[getProductPacking]", {
    productId: String(product?._id || ""),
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
    productId: String(product?._id || ""),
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
    productId: String(product?._id || ""),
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

export const isRcPosted = (status) => status === true || status === "true";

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
    _id: existing._id,
    data: {
      TotalQuantity: newQty,
      AvgRate: avgRate,
      Amount: newQty * avgRate,
      ProductName: product.ProductName,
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
        ProductName: product.ProductName,
        Product: product._id,
        Store,
        Location,
        TotalQuantity: totalBoxes,
        AvgRate: rate,
        Amount: totalBoxes * rate,
      },
    };
    console.log("[buildStockUpsert] create", {
      productId: String(product?._id || ""),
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
      ProductName: product.ProductName,
    },
  };
  console.log("[buildStockUpsert] update", {
    productId: String(product?._id || ""),
    stockId: String(existing._id),
    oldQty,
    addBoxes: totalBoxes,
    newQty,
    AvgRate: newAvg,
    Amount: updated.data.Amount,
  });
  return updated;
};
