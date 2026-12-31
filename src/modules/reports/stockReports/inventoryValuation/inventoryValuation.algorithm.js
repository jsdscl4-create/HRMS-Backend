/**
 * Exact port of JS-ERP buildInventoryValuationRows (by-product cost ledger).
 * Enrichment maps are pre-built on the server (no FE N+1 finds).
 */

const formatDate = (dateString) => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return String(dateString || "");
  return date
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .replace(",", "");
};

const idOf = (value) => String(value?._id ?? value ?? "").trim();

const storeAllowed = (list, storeId) => {
  const target = idOf(storeId);
  if (!target) return false;
  return (Array.isArray(list) ? list : []).some((item) => idOf(item) === target);
};

const n = (value) => Number(value) || 0;

/**
 * @param {object} opts
 * @param {object[]} opts.data GetDataByDateProduct rows
 * @param {string} opts.beforeDate YYYY-MM-DD (startDate - 1 day)
 * @param {string[]} opts.userStores
 * @param {string[]} opts.selectedStores
 * @param {string} opts.productId
 * @param {string} opts.productName
 * @param {Map<string,string>} opts.storeNameById
 * @param {Map<string,string>} opts.locationNameById
 * @param {Map<string,string>} opts.clientNameById
 */
export const buildInventoryValuationRows = ({
  data,
  beforeDate,
  userStores = [],
  selectedStores = [],
  productId,
  productName = "",
  storeNameById = new Map(),
  locationNameById = new Map(),
  clientNameById = new Map(),
}) => {
  if (!Array.isArray(data) || data.length === 0) return [];

  const loginStores = Array.isArray(userStores) ? userStores : [];
  const selected = Array.isArray(selectedStores) ? selectedStores : [];
  const productLabel = productName || "";

  let totalOpeningBox = 0;
  let totalPerBoxCost = 0;
  let totalBalanceCost = 0;

  const openingRecord = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "opneingQty"),
  );
  const openingPurchase = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "totalPurchaseBoxBefore"),
  );
  const openingSale = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "totalSaleBoxBefore"),
  );
  const OpeningfomBox = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "BeforefromValue"),
  );
  const OpeningRomTo = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "BeforeToValue"),
  );
  const openingTrnsferOut = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "TransferOutBoxesBefore"),
  );
  const openingTrnsferIn = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "TransferInBoxesBefore"),
  );
  const OpeningSalesReturn = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "totalReturnBoxBefore"),
  );
  const opneingStockReplace = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "totalBoxesToReplacementBefore"),
  );
  const openingPurchaseReturnBox = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "totalPurchaseReturnBoxBefore"),
  );
  const totalDCBoxBeforeRows = data.filter((item) =>
    Object.prototype.hasOwnProperty.call(item, "totalDCBoxBefore"),
  );

  const totalOpening = openingRecord
    .concat(openingPurchase)
    .concat(openingSale)
    .concat(OpeningfomBox)
    .concat(OpeningRomTo)
    .concat(openingTrnsferOut)
    .concat(openingTrnsferIn)
    .concat(OpeningSalesReturn)
    .concat(opneingStockReplace)
    .concat(openingPurchaseReturnBox)
    .concat(totalDCBoxBeforeRows);

  const sortedbydate = totalOpening.sort((a, b) => {
    if (!a.date && !b.date) return 0;
    if (!a.date) return -1;
    if (!b.date) return 1;
    return new Date(a.date) - new Date(b.date);
  });

  for (const obj of sortedbydate) {
    const open = n(obj.opneingQty);
    const openValue = n(obj.opneingQtyValueExclGst);
    const sale = n(obj.totalSaleBoxBefore);
    const purchase = n(obj.totalPurchaseBoxBefore);
    const salesReturn = n(obj.totalReturnBoxBefore);
    const purchaseReturn = n(obj.totalPurchaseReturnBoxBefore);
    const TransferOutBoxesBefore = n(obj.TransferOutBoxesBefore);
    const TransferInBoxesBefore = n(obj.TransferInBoxesBefore);
    const TotalDCBoxBefore = n(obj.totalDCBoxBefore);
    const TransferInValue = n(obj.TransferInAmountBefore);
    const purchaseValue = n(obj.totalPurchaseValueExclGst);
    const SalesReturnValue = n(obj.TotalSRValueExclGstBefore);
    const stockReplacement = n(obj.totalBoxesToReplacementBefore);

    if ("opneingQty" in obj) {
      totalOpeningBox += open;
      totalPerBoxCost = openValue;
      totalBalanceCost = totalOpeningBox * totalPerBoxCost;
    }

    if ("totalSaleBoxBefore" in obj) {
      if (!storeAllowed(loginStores, obj.Store)) continue;
      totalOpeningBox -= sale;
      totalBalanceCost -= sale * totalPerBoxCost;
    }

    // Old checks totalValueToReplacementBefore but uses boxes qty field.
    if ("totalValueToReplacementBefore" in obj) {
      if (!storeAllowed(loginStores, obj.Store)) continue;
      totalOpeningBox -= stockReplacement;
      totalBalanceCost -= stockReplacement * totalPerBoxCost;
    }

    if ("TransferOutBoxesBefore" in obj) {
      if (!storeAllowed(selected, obj.StoreFrom)) continue;
      totalOpeningBox -= TransferOutBoxesBefore;
      totalBalanceCost -= TransferOutBoxesBefore * totalPerBoxCost;
    }

    if ("totalDCBoxBefore" in obj) {
      totalOpeningBox -= TotalDCBoxBefore;
      totalBalanceCost -= TotalDCBoxBefore * totalPerBoxCost;
    }

    if ("totalPurchaseReturnBoxBefore" in obj) {
      totalOpeningBox -= purchaseReturn;
      totalBalanceCost -= purchaseReturn * totalPerBoxCost;
    }

    if ("totalPurchaseBoxBefore" in obj) {
      if (!storeAllowed(loginStores, obj.Store)) continue;
      totalOpeningBox += purchase;
      totalBalanceCost += purchaseValue;
      totalPerBoxCost =
        totalOpeningBox > 0 ? totalBalanceCost / totalOpeningBox : 0;
    }

    if ("totalReturnBoxBefore" in obj) {
      if (!storeAllowed(loginStores, obj.Store)) continue;
      totalOpeningBox += salesReturn;
      totalBalanceCost += SalesReturnValue;
      totalPerBoxCost =
        totalOpeningBox > 0 ? totalBalanceCost / totalOpeningBox : 0;
    }

    if ("TransferInBoxesBefore" in obj) {
      if (!storeAllowed(selected, obj.StoreTo)) continue;
      totalOpeningBox += TransferInBoxesBefore;
      totalBalanceCost += TransferInValue;
      totalPerBoxCost =
        totalOpeningBox > 0 ? totalBalanceCost / totalOpeningBox : 0;
    }
  }

  const transactions = data
    .filter(
      (item) =>
        item.type === "Purchase" ||
        item.type === "Issue" ||
        item.type === "TransferIn" ||
        item.type === "TransferOut" ||
        item.type === "Return" ||
        item.type === "StockReplacement" ||
        item.type === "PurchaseReturn" ||
        item.type === "StockAdjustment",
    )
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const rows = [];
  let currentBalanceQty = totalOpeningBox;
  let currentBalanceCost = totalOpeningBox * totalPerBoxCost;
  let currentperBox = totalPerBoxCost;

  rows.push({
    id: 0,
    seq: 0,
    date: formatDate(beforeDate),
    type: "Opening",
    ProductName: productLabel,
    invoice: "-",
    Client: "",
    SalesFlowRef: "",
    Store: "",
    location: "",
    quantity: totalOpeningBox,
    perBoxCost: Number.parseFloat(totalPerBoxCost).toFixed(5),
    totalCost: (
      Number.parseFloat(totalPerBoxCost) * totalOpeningBox
    ).toFixed(5),
    balanceQty: totalOpeningBox,
    balanceCost: (
      Number.parseFloat(totalPerBoxCost) * totalOpeningBox
    ).toFixed(5),
    avgCostPerBox: Number.parseFloat(totalPerBoxCost).toFixed(5),
  });

  currentBalanceQty = totalOpeningBox;
  currentBalanceCost = totalOpeningBox * totalPerBoxCost;
  currentperBox = Number.parseFloat(totalPerBoxCost).toFixed(5);

  const storeName = (id) => storeNameById.get(idOf(id)) || "";
  const locationName = (id) => locationNameById.get(idOf(id)) || "";
  const clientName = (id) => clientNameById.get(idOf(id)) || "";

  transactions.forEach((transaction, index) => {
    if (transaction.type === "Purchase") {
      const qty = n(transaction.totalPurchaseBox);
      const cost = n(transaction.totalPurchaseValueExclGst);
      const perBoxCost = qty ? (cost / qty).toFixed(4) : "0.0000";

      currentBalanceQty += qty;
      rows.push({
        id: index + 1,
        seq: rows.length,
        date: formatDate(transaction.date),
        ProductName: productLabel,
        SalesFlowRef: transaction.SalesFlowRef || "",
        invoice: `Pr${transaction.invoice ?? ""}`,
        type: "Purchase",
        quantity: qty,
        perBoxCost,
        totalCost: cost.toFixed(5),
        balanceQty: currentBalanceQty,
        balanceCost: (currentBalanceCost + cost).toFixed(5),
        avgCostPerBox: (
          (currentBalanceCost + cost) /
          currentBalanceQty
        ).toFixed(5),
        Store: storeName(transaction.Store),
        location: locationName(transaction.LocationFrom || transaction.Location),
        Client: "",
      });
      currentBalanceCost += cost;
      currentperBox = (currentBalanceCost / currentBalanceQty).toFixed(5);
      return;
    }

    if (transaction.type === "Issue") {
      const qty = n(transaction.totalSaleBox || transaction.totalDCBox);
      const avg =
        currentBalanceQty > 0 ? currentBalanceCost / currentBalanceQty : 0;
      rows.push({
        id: index + 1,
        seq: rows.length,
        date: formatDate(transaction.date),
        ProductName: productLabel,
        SalesFlowRef: transaction.SalesFlowRef || "",
        Client: clientName(transaction.Client),
        invoice: transaction.invoice
          ? `SL${transaction.invoice}`
          : transaction.DCCode
            ? `DC${transaction.DCCode}`
            : "-",
        type: transaction.type,
        quantity: qty,
        totalCost: (qty * avg).toFixed(5),
        perBoxCost: currentperBox,
        balanceQty: currentBalanceQty - qty,
        balanceCost: ((currentBalanceQty - qty) * n(currentperBox)).toFixed(5),
        avgCostPerBox: currentperBox,
        Store: storeName(transaction.Store),
        location: locationName(transaction.LocationFrom || transaction.Location),
      });
      currentBalanceQty -= qty;
      currentBalanceCost -= Number.parseFloat((qty * n(currentperBox)).toFixed(5));
      return;
    }

    if (transaction.type === "StockReplacement") {
      const qty = Number.parseInt(transaction.totalBoxesReplacementTo, 10) || 0;
      const avg =
        currentBalanceQty > 0 ? currentBalanceCost / currentBalanceQty : 0;
      rows.push({
        id: index + 1,
        seq: rows.length,
        date: formatDate(transaction.date),
        ProductName: productLabel,
        SalesFlowRef: transaction.SalesFlowRef || "",
        invoice: `StockRep${transaction.invoice ?? ""}`,
        type: transaction.type,
        quantity: qty,
        totalCost: (qty * avg).toFixed(5),
        perBoxCost: currentperBox,
        balanceQty: currentBalanceQty - qty,
        balanceCost: ((currentBalanceQty - qty) * n(currentperBox)).toFixed(5),
        avgCostPerBox: currentperBox,
        Store: storeName(transaction.Store),
        location: locationName(transaction.LocationFrom || transaction.Location),
        Client: "",
      });
      currentBalanceQty -= qty;
      currentBalanceCost -= Number.parseFloat((qty * n(currentperBox)).toFixed(5));
      return;
    }

    if (transaction.type === "PurchaseReturn") {
      const qty = Number.parseInt(transaction.totalPurchaseReturnBox, 10) || 0;
      const avg =
        currentBalanceQty > 0 ? currentBalanceCost / currentBalanceQty : 0;
      rows.push({
        id: index + 1,
        seq: rows.length,
        date: formatDate(transaction.date),
        ProductName: productLabel,
        SalesFlowRef: transaction.SalesFlowRef || "",
        invoice: `PurchaseReturn${transaction.invoice ?? ""}`,
        type: transaction.type,
        quantity: qty,
        totalCost: (qty * avg).toFixed(5),
        perBoxCost: currentperBox,
        balanceQty: currentBalanceQty - qty,
        balanceCost: ((currentBalanceQty - qty) * n(currentperBox)).toFixed(5),
        avgCostPerBox: currentperBox,
        Store: storeName(transaction.Store),
        location: locationName(transaction.LocationFrom || transaction.Location),
        Client: "",
      });
      currentBalanceQty -= qty;
      currentBalanceCost -= Number.parseFloat((qty * n(currentperBox)).toFixed(5));
      return;
    }

    if (transaction.type === "StockAdjustment") {
      const lessBox = n(transaction.totalAdjustmentLessBox);
      const addBox = n(transaction.totalAdjustmentAddBox);

      if (lessBox > 0) {
        rows.push({
          id: index + 1,
          seq: rows.length,
          date: formatDate(transaction.date),
          ProductName: productLabel,
          invoice: "Adj Less",
          type: "StockAdj Less",
          quantity: -lessBox,
          totalCost: (-lessBox * n(currentperBox)).toFixed(5),
          perBoxCost: currentperBox,
          balanceQty: currentBalanceQty - lessBox,
          balanceCost: (
            (currentBalanceQty - lessBox) *
            n(currentperBox)
          ).toFixed(5),
          avgCostPerBox: currentperBox,
          Store: storeName(transaction.Store),
          location: locationName(transaction.Location),
          Client: "",
          SalesFlowRef: "",
        });
        currentBalanceQty -= lessBox;
        currentBalanceCost -= Number.parseFloat(
          (lessBox * n(currentperBox)).toFixed(5),
        );
      }

      if (addBox > 0) {
        rows.push({
          id: index + 1,
          seq: rows.length,
          date: formatDate(transaction.date),
          ProductName: productLabel,
          invoice: "Adj Add",
          type: "StockAdj Add",
          quantity: addBox,
          totalCost: (addBox * n(currentperBox)).toFixed(5),
          perBoxCost: currentperBox,
          balanceQty: currentBalanceQty + addBox,
          balanceCost: (
            (currentBalanceQty + addBox) *
            n(currentperBox)
          ).toFixed(5),
          avgCostPerBox: currentperBox,
          Store: storeName(transaction.Store),
          location: locationName(transaction.Location),
          Client: "",
          SalesFlowRef: "",
        });
        currentBalanceQty += addBox;
        currentBalanceCost += Number.parseFloat(
          (addBox * n(currentperBox)).toFixed(5),
        );
      }
      return;
    }

    if (transaction.type === "TransferIn") {
      if (!storeAllowed(selected, transaction.StoreTo)) return;
      const qty = n(transaction.totalInBoxes);
      const cost = n(transaction.TransferInAmount);
      const perBoxCost = qty ? (cost / qty).toFixed(4) : "0.0000";
      currentBalanceQty += qty;
      rows.push({
        id: index + 1,
        seq: rows.length,
        date: formatDate(transaction.date),
        ProductName: productLabel,
        SalesFlowRef: transaction.SalesFlowRef || "",
        invoice: `Tr${transaction.TransferCode ?? ""}`,
        type: "TransferIn",
        quantity: qty,
        perBoxCost,
        totalCost: cost.toFixed(5),
        balanceQty: currentBalanceQty,
        balanceCost: (currentBalanceCost + cost).toFixed(5),
        avgCostPerBox: (
          (currentBalanceCost + cost) /
          currentBalanceQty
        ).toFixed(5),
        Store: storeName(transaction.StoreTo),
        location: locationName(transaction.LocationFrom || transaction.Location),
        Client: "",
      });
      currentBalanceCost += cost;
      currentperBox = (currentBalanceCost / currentBalanceQty).toFixed(5);
      return;
    }

    if (transaction.type === "TransferOut") {
      if (!storeAllowed(selected, transaction.StoreFrom)) return;
      const qty = n(transaction.totalOutBoxes);
      const totalCost = qty * n(currentperBox);
      // Old display quirk: balanceCost uses parseInt(TrsferOutGrossAmount)
      const grossQuirk = Number.parseInt(transaction.TrsferOutGrossAmount, 10) || 0;
      currentBalanceQty -= qty;
      rows.push({
        id: index + 1,
        seq: rows.length,
        date: formatDate(transaction.date),
        ProductName: productLabel,
        SalesFlowRef: transaction.SalesFlowRef || "",
        invoice: `TrOut${transaction.TransferCode ?? ""}`,
        type: "Transfer Out",
        quantity: qty,
        perBoxCost: currentperBox,
        totalCost: totalCost.toFixed(5),
        balanceQty: currentBalanceQty,
        balanceCost: (currentBalanceCost - grossQuirk).toFixed(5),
        avgCostPerBox: currentperBox,
        Store: storeName(transaction.StoreFrom),
        location: locationName(transaction.LocationFrom || transaction.Location),
        Client: "",
      });
      currentBalanceCost -= totalCost;
      currentperBox =
        currentBalanceQty > 0
          ? (currentBalanceCost / currentBalanceQty).toFixed(5)
          : "0.00000";
      return;
    }

    if (transaction.type === "Return") {
      const qty = n(transaction.totalReturnBox);
      const cost = n(transaction.totalValueExclReturnGst);
      const perBoxCost = qty ? (cost / qty).toFixed(5) : "0.00000";
      currentBalanceQty += qty;
      rows.push({
        id: index + 1,
        seq: rows.length,
        date: formatDate(transaction.date),
        ProductName: productLabel,
        SalesFlowRef: transaction.SalesFlowRef || "",
        invoice: `Sr${transaction.invoice ?? ""}`,
        type: "SR",
        quantity: qty,
        perBoxCost,
        totalCost: cost.toFixed(5),
        balanceQty: currentBalanceQty,
        balanceCost: (currentBalanceCost + cost).toFixed(5),
        avgCostPerBox: (
          (currentBalanceCost + cost) /
          currentBalanceQty
        ).toFixed(5),
        Store: storeName(transaction.Store),
        location: locationName(transaction.Location),
        Client: "",
      });
      currentBalanceCost += cost;
      currentperBox = (currentBalanceCost / currentBalanceQty).toFixed(5);
    }
  });

  return rows;
};

const IN_TYPES = new Set(["Purchase", "TransferIn", "SR", "StockAdj Add"]);
const OUT_TYPES = new Set([
  "Issue",
  "Transfer Out",
  "StockReplacement",
  "PurchaseReturn",
  "StockAdj Less",
]);

export const summarizeInventoryValuationRows = (rows = []) => {
  const opening = rows.find((row) => row.type === "Opening") || null;
  const closing = rows.length ? rows[rows.length - 1] : null;
  let inwardQty = 0;
  let outwardQty = 0;
  for (const row of rows) {
    if (row.type === "Opening") continue;
    const qty = Math.abs(n(row.quantity));
    if (IN_TYPES.has(row.type)) inwardQty += qty;
    if (OUT_TYPES.has(row.type)) outwardQty += qty;
  }
  return {
    openingQty: n(opening?.quantity ?? opening?.balanceQty),
    inwardQty,
    outwardQty,
    closingQty: n(closing?.balanceQty),
    closingValue: n(closing?.balanceCost),
    avgCostPerBox: n(closing?.avgCostPerBox),
    lineCount: Math.max(rows.length - (opening ? 1 : 0), 0),
  };
};
