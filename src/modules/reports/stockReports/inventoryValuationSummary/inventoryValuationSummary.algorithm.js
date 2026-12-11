/**
 * Exact port of JS-ERP InventoryValutionReportPopup weighted-average summary.
 * Input: GetDataByDate dump rows. Output: per-product closing qty/cost/avg.
 */

const finiteQty = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Number.parseFloat(n.toFixed(5)) : 0;
};

const n = (value) => Number(value) || 0;

const idOf = (value) => String(value?._id ?? value ?? "").trim();

const has = (item, key) =>
  Object.prototype.hasOwnProperty.call(item || {}, key);

/** Old popup uses ===; also normalize ObjectId/string hex. */
const sameId = (a, b) => {
  if (a === b) return true;
  const left = idOf(a);
  const right = idOf(b);
  if (!left || !right) return false;
  return left === right;
};

/**
 * Before-row store gate (old popup isAllowed).
 * Opening / adjustment before rows match on Store (ObjectId-safe via sameId).
 */
const isBeforeAllowed = (item, selectedStoreId) => {
  if (!selectedStoreId) return true;

  if (has(item, "opneingQty")) {
    return sameId(item.Store, selectedStoreId);
  }

  if (
    has(item, "totalSaleBoxBefore") ||
    has(item, "totalPurchaseBoxBefore") ||
    has(item, "totalReturnBoxBefore") ||
    has(item, "totalBoxesToReplacementBefore") ||
    has(item, "totalPurchaseReturnBoxBefore") ||
    has(item, "totalRCBoxBefore") ||
    has(item, "totalDCBoxBefore") ||
    has(item, "totalAdjustmentLessBoxBefore") ||
    has(item, "totalAdjustmentAddBoxBefore")
  ) {
    return sameId(item.Store, selectedStoreId);
  }

  if (has(item, "TransferOutBoxesBefore")) {
    return sameId(item.StoreFrom, selectedStoreId);
  }

  if (has(item, "TransferInBoxesBefore")) {
    return sameId(item.StoreTo, selectedStoreId);
  }

  return true;
};

const isPeriodAllowed = (transaction, selectedStoreId) => {
  if (!selectedStoreId) return true;
  if (transaction.type === "TransferOut") {
    return sameId(transaction.StoreFrom, selectedStoreId);
  }
  if (transaction.type === "TransferIn") {
    return sameId(transaction.StoreTo, selectedStoreId);
  }
  return sameId(transaction.Store, selectedStoreId);
};

const applyBefore = (product, item) => {
  if (has(item, "opneingQty")) {
    const open = n(item.opneingQty);
    const openValue = n(item.opneingQtyValueExclGst);
    product.totalOpeningBox += open;
    product.totalBalanceCost += open * openValue;
    product.totalPerBoxCost =
      product.totalOpeningBox > 0
        ? product.totalBalanceCost / product.totalOpeningBox
        : 0;
  }

  if (has(item, "totalPurchaseBoxBefore")) {
    const purchase = n(item.totalPurchaseBoxBefore);
    const purchaseValue = n(item.totalPurchaseValueExclGst);
    product.totalOpeningBox += purchase;
    product.totalBalanceCost += purchaseValue;
    product.totalPerBoxCost =
      product.totalOpeningBox > 0
        ? product.totalBalanceCost / product.totalOpeningBox
        : 0;
  }

  if (has(item, "totalSaleBoxBefore")) {
    const sale = n(item.totalSaleBoxBefore);
    product.totalOpeningBox -= sale;
    product.totalBalanceCost -= sale * product.totalPerBoxCost;
  }

  if (has(item, "TransferOutBoxesBefore")) {
    const transferOut = n(item.TransferOutBoxesBefore);
    product.totalOpeningBox -= transferOut;
    product.totalBalanceCost -= transferOut * product.totalPerBoxCost;
  }

  if (has(item, "TransferInBoxesBefore")) {
    const transferIn = n(item.TransferInBoxesBefore);
    const transferInValue = n(item.TransferInAmountBefore);
    product.totalOpeningBox += transferIn;
    product.totalBalanceCost += transferInValue;
    product.totalPerBoxCost =
      product.totalOpeningBox > 0
        ? product.totalBalanceCost / product.totalOpeningBox
        : 0;
  }

  if (has(item, "totalReturnBoxBefore")) {
    const salesReturn = n(item.totalReturnBoxBefore);
    const salesReturnValue = n(item.TotalSRValueExclGstBefore);
    product.totalOpeningBox += salesReturn;
    product.totalBalanceCost += salesReturnValue;
    product.totalPerBoxCost =
      product.totalOpeningBox > 0
        ? product.totalBalanceCost / product.totalOpeningBox
        : 0;
  }

  if (has(item, "totalPurchaseReturnBoxBefore")) {
    const purchaseReturn = n(item.totalPurchaseReturnBoxBefore);
    product.totalOpeningBox -= purchaseReturn;
    product.totalBalanceCost -= purchaseReturn * product.totalPerBoxCost;
  }

  if (has(item, "totalBoxesToReplacementBefore")) {
    const stockReplacement = n(item.totalBoxesToReplacementBefore);
    product.totalOpeningBox -= stockReplacement;
    product.totalBalanceCost -= stockReplacement * product.totalPerBoxCost;
  }

  if (has(item, "totalAdjustmentLessBoxBefore")) {
    const adjLess = n(item.totalAdjustmentLessBoxBefore);
    product.totalOpeningBox -= adjLess;
    product.totalBalanceCost -= adjLess * product.totalPerBoxCost;
  }

  if (has(item, "totalAdjustmentAddBoxBefore")) {
    const adjAdd = n(item.totalAdjustmentAddBoxBefore);
    product.totalOpeningBox += adjAdd;
    product.totalBalanceCost += adjAdd * product.totalPerBoxCost;
  }

  if (has(item, "totalRCBoxBefore")) {
    const rcQty = n(item.totalRCBoxBefore);
    const rcValue = n(item.totalRCValueExclGst);
    product.totalOpeningBox += rcQty;
    product.totalBalanceCost += rcValue;
    product.totalPerBoxCost =
      product.totalOpeningBox > 0
        ? product.totalBalanceCost / product.totalOpeningBox
        : 0;
  }

  if (has(item, "totalDCBoxBefore")) {
    const dcQty = n(item.totalDCBoxBefore);
    product.totalOpeningBox -= dcQty;
    product.totalBalanceCost -= dcQty * product.totalPerBoxCost;
  }
};

const applyPeriod = (product, transaction) => {
  switch (transaction.type) {
    case "Purchase": {
      const purchaseQty = n(transaction.totalPurchaseBox);
      const purchaseValue = n(transaction.totalPurchaseValueExclGst);
      product.totalOpeningBox += purchaseQty;
      product.totalBalanceCost += purchaseValue;
      product.totalPerBoxCost =
        product.totalOpeningBox > 0
          ? product.totalBalanceCost / product.totalOpeningBox
          : 0;
      break;
    }
    case "Issue": {
      const saleQty =
        n(transaction.totalSaleBox) + n(transaction.totalDCBox);
      product.totalOpeningBox -= saleQty;
      product.totalBalanceCost -= saleQty * product.totalPerBoxCost;
      break;
    }
    case "RC": {
      if (!has(transaction, "totalRCBox")) break;
      const rcQty = n(transaction.totalRCBox);
      const rcValue = n(transaction.totalRCValueExclGst);
      product.totalOpeningBox += rcQty;
      product.totalBalanceCost += rcValue;
      product.totalPerBoxCost =
        product.totalOpeningBox > 0
          ? product.totalBalanceCost / product.totalOpeningBox
          : 0;
      break;
    }
    case "Return": {
      const returnQty = n(transaction.totalReturnBox);
      const returnValue = n(transaction.totalValueExclReturnGst);
      product.totalOpeningBox += returnQty;
      product.totalBalanceCost += returnValue;
      product.totalPerBoxCost =
        product.totalOpeningBox > 0
          ? product.totalBalanceCost / product.totalOpeningBox
          : 0;
      break;
    }
    case "TransferIn": {
      const transferInQty = n(transaction.totalInBoxes);
      const transferInValue = n(transaction.TransferInAmount);
      product.totalOpeningBox += transferInQty;
      product.totalBalanceCost += transferInValue;
      product.totalPerBoxCost =
        product.totalOpeningBox > 0
          ? product.totalBalanceCost / product.totalOpeningBox
          : 0;
      break;
    }
    case "TransferOut": {
      const transferOutQty = n(transaction.totalOutBoxes);
      product.totalOpeningBox -= transferOutQty;
      product.totalBalanceCost -= transferOutQty * product.totalPerBoxCost;
      break;
    }
    case "StockReplacement": {
      const replacementQty = n(transaction.totalBoxesReplacementTo);
      product.totalOpeningBox -= replacementQty;
      product.totalBalanceCost -= replacementQty * product.totalPerBoxCost;
      break;
    }
    case "PurchaseReturn": {
      const purchaseReturnQty = n(transaction.totalPurchaseReturnBox);
      product.totalOpeningBox -= purchaseReturnQty;
      product.totalBalanceCost -=
        purchaseReturnQty * product.totalPerBoxCost;
      break;
    }
    case "StockAdjustment": {
      const adjLessBox = n(transaction.totalAdjustmentLessBox);
      const adjAddBox = n(transaction.totalAdjustmentAddBox);
      product.totalOpeningBox -= adjLessBox;
      product.totalBalanceCost -= adjLessBox * product.totalPerBoxCost;
      product.totalOpeningBox += adjAddBox;
      product.totalBalanceCost += adjAddBox * product.totalPerBoxCost;
      product.totalPerBoxCost =
        product.totalOpeningBox > 0
          ? product.totalBalanceCost / product.totalOpeningBox
          : 0;
      break;
    }
    default:
      break;
  }
};

/**
 * @param {object[]} source GetDataByDate rows
 * @param {{ asOfDate: string, storeId?: string }} opts
 * @returns {{ productId: string, balanceQty: number, balanceCost: number, avgCost: number }[]}
 */
export const computeInventoryValuationSummary = (source, opts = {}) => {
  const asOfDate = String(opts.asOfDate || "").slice(0, 10);
  const selectedStoreId = opts.storeId ? String(opts.storeId).trim() : "";
  const asOfCutoff = asOfDate ? new Date(asOfDate) : null;

  const rows = Array.isArray(source) ? source : [];
  const Openingmerged = rows.reduce((acc, item) => {
    if (!item || typeof item !== "object") return acc;
    const key = idOf(item.product);
    if (!key) return acc;

    if (!acc[key]) {
      acc[key] = {
        product: key,
        totalOpeningBox: 0,
        totalPerBoxCost: 0,
        totalBalanceCost: 0,
      };
    }

    if (!isBeforeAllowed(item, selectedStoreId)) return acc;
    applyBefore(acc[key], item);
    return acc;
  }, {});

  Object.keys(Openingmerged).forEach((productId) => {
    const product = Openingmerged[productId];
    const currentTransactions = rows.filter((item) => {
      const txDate = item?.date || item?.DCDate;
      if (!item || item.product == null || !item.type || !txDate) return false;
      if (idOf(item.product) !== productId) return false;
      if (!asOfCutoff) return true;
      return new Date(txDate) <= asOfCutoff;
    });

    currentTransactions.sort(
      (a, b) =>
        new Date(a.date || a.DCDate) - new Date(b.date || b.DCDate),
    );

    currentTransactions.forEach((transaction) => {
      if (!isPeriodAllowed(transaction, selectedStoreId)) return;
      applyPeriod(product, transaction);
    });
  });

  return Object.values(Openingmerged).map((item) => ({
    productId: item.product,
    balanceQty: finiteQty(item.totalOpeningBox),
    balanceCost: finiteQty(item.totalBalanceCost),
    avgCost: finiteQty(item.totalPerBoxCost),
  }));
};
