import {
  orderBookerAchievementDefaultLimit,
  orderBookerAchievementDefaultStoreId,
  orderBookerAchievementExportBatch,
} from "../../../../constants/OrderBookerAchievement.constants.js";
import { labels } from "../../../../labels/index.js";
import { round2 } from "../../../../utils/number.js";
import { createOrderBookerAchievementWriter } from "./orderBookerAchievement.export.js";
import {
  clientAllowedInUserCity,
  clientIdSetForUserCity,
} from "../../../../utils/userCityScope.js";
import {
  OrderBookerAchievementRepository,
  periodFromMonth,
} from "./orderBookerAchievement.repository.js";

const repo = new OrderBookerAchievementRepository();

const text = (value) => String(value ?? "").trim();
const money = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const emptyTotals = () => ({
  totalTarget: 0,
  totalSales: 0,
  totalOrder: 0,
  totalDC: 0,
  totalRemain: 0,
  totalNetSales: 0,
  count: 0,
});

const sumKey = (bookerId, productId) => `${bookerId}||${productId}`;
const clientProductKey = (clientId, productId) => `${clientId}||${productId}`;

const achievementPct = (units, target) =>
  target > 0 ? round2((units / target) * 100) : 0;

const matchesSearch = (row, search) => {
  const needle = text(search).toLowerCase();
  if (!needle) return true;
  return [
    row.OrderBooker,
    row.ZSM,
    row.Zone,
    row.Region,
    row.SKUCode,
    row.SKU,
  ].some((value) => text(value).toLowerCase().includes(needle));
};

const compare = (a, b, sortBy, sortDir) => {
  const dir = sortDir === "desc" ? -1 : 1;
  const left = a[sortBy];
  const right = b[sortBy];
  if (typeof left === "number" && typeof right === "number") {
    return (left - right) * dir;
  }
  const result = String(left ?? "").localeCompare(String(right ?? ""), undefined, {
    numeric: true,
    sensitivity: "base",
  });
  if (result) return result * dir;
  return String(a.OrderBooker ?? "").localeCompare(String(b.OrderBooker ?? ""));
};

const sumTotals = (rows) => {
  const totals = emptyTotals();
  for (const row of rows) {
    totals.totalTarget += row.Target || 0;
    totals.totalSales += row.SalesBox || 0;
    totals.totalOrder += row.OrderBox || 0;
    totals.totalDC += row.DCBox || 0;
    totals.totalRemain += row.RemainOrders || 0;
    totals.totalNetSales += row.NetSales || 0;
  }
  totals.count = rows.length;
  return {
    totalTarget: round2(totals.totalTarget),
    totalSales: round2(totals.totalSales),
    totalOrder: round2(totals.totalOrder),
    totalDC: round2(totals.totalDC),
    totalRemain: round2(totals.totalRemain),
    totalNetSales: round2(totals.totalNetSales),
    count: totals.count,
  };
};

const addQty = (map, key, carton, amount = 0) => {
  let entry = map.get(key);
  if (!entry) {
    entry = { carton: 0, amount: 0 };
    map.set(key, entry);
  }
  entry.carton += money(carton);
  entry.amount += money(amount);
};

export const buildOrderBookerAchievementRows = async (filters = {}, user) => {
  await repo.ensureIndexes();
  const { startDate, endDate } = periodFromMonth(filters.month);
  const cityClientIds = await clientIdSetForUserCity(user);
  const scopedStores = Array.isArray(filters.storeIds)
    ? filters.storeIds.map(String).filter(Boolean)
    : [];
  const storeId =
    filters.storeId ||
    (scopedStores.length ? scopedStores : orderBookerAchievementDefaultStoreId);

  const [products, bookers, distributors, targets, orderLines, dcLines] =
    await Promise.all([
      repo.findProducts(filters.productIds),
      repo.findOrderBookers(filters.orderBookerIds),
      repo.findDistributors(),
      repo.findTargets(filters.month, filters.orderBookerIds),
      repo.findOrderLines(startDate, endDate),
      repo.findDcLines(startDate, endDate),
    ]);

  const productById = new Map(
    products.map((product) => [String(product._id), product]),
  );
  const productIds = [...productById.keys()];

  const sales = await repo.findSalesLines({
    startDate,
    endDate,
    storeId,
    productIds,
  });

  const bookerById = new Map(
    bookers.map((booker) => [String(booker._id), booker]),
  );
  const geo = await repo.loadGeoMaps(bookers);

  const clientsByBooker = new Map();
  const bookerByClient = new Map();
  for (const dist of distributors) {
    const clientId = String(dist._id);
    if (!clientAllowedInUserCity(clientId, cityClientIds)) continue;
    const bookerId = text(dist.OrderBooker) || "Un_define";
    bookerByClient.set(clientId, bookerId);
    if (!clientsByBooker.has(bookerId)) clientsByBooker.set(bookerId, []);
    clientsByBooker.get(bookerId).push(clientId);
  }

  const selectedBookerIds = new Set(
    (filters.orderBookerIds || []).map(String).filter(Boolean),
  );
  const bookerFilterActive = selectedBookerIds.size > 0;

  // Sales keyed by booker||product (OrderBooker from distributor master)
  const salesMap = new Map();
  for (const line of sales) {
    const productId = text(line.Product);
    if (!productById.has(productId)) continue;
    const clientId = text(line.Client);
    if (!clientAllowedInUserCity(clientId, cityClientIds)) continue;
    const bookerId = bookerByClient.get(clientId) || "Un_define";
    if (bookerFilterActive && !selectedBookerIds.has(bookerId)) continue;
    addQty(salesMap, sumKey(bookerId, productId), line.carton, line.ProductAmount);
  }

  // Order/DC keyed by client||product then rolled up per booker||product
  const orderByClientProduct = new Map();
  for (const line of orderLines) {
    const productId = text(line.Product);
    if (!productById.has(productId)) continue;
    if (!clientAllowedInUserCity(line.Client, cityClientIds)) continue;
    addQty(
      orderByClientProduct,
      clientProductKey(text(line.Client), productId),
      line.carton,
    );
  }

  const dcByClientProduct = new Map();
  for (const line of dcLines) {
    const productId = text(line.Product);
    if (!productById.has(productId)) continue;
    if (!clientAllowedInUserCity(line.Client, cityClientIds)) continue;
    addQty(
      dcByClientProduct,
      clientProductKey(text(line.Client), productId),
      line.carton,
    );
  }

  const targetByBooker = new Map();
  for (const target of targets) {
    targetByBooker.set(String(target.OrderBooker), target);
  }

  const bookerIdsToWalk = bookerFilterActive
    ? [...selectedBookerIds]
    : [...bookerById.keys()];

  const rows = [];
  for (const bookerId of bookerIdsToWalk) {
    const booker = bookerById.get(bookerId);
    if (!booker) continue;
    const targetDoc = targetByBooker.get(bookerId);
    if (!targetDoc?.TargetData?.length) continue;
    if (cityClientIds && !(clientsByBooker.get(bookerId) || []).length) continue;

    const zsmId = text(booker.ZSM);
    const zsm = zsmId ? geo.zsmById.get(zsmId) : null;
    const zoneId = text(zsm?.Zone);
    const zone = zoneId ? geo.zoneById.get(zoneId) : null;
    const regionId = text(zone?.Region);
    const region = regionId ? geo.regionById.get(regionId) : null;

    const clientIds = clientsByBooker.get(bookerId) || [];

    for (const targetItem of targetDoc.TargetData) {
      const productId = text(targetItem.product);
      const product = productById.get(productId);
      if (!product) continue;

      const targetCartons = money(targetItem.carton);
      const boxInCarton = money(product.BoxinCarton) || 1;

      const salesEntry = salesMap.get(sumKey(bookerId, productId)) || {
        carton: 0,
        amount: 0,
      };
      const salesInUnits = salesEntry.carton / boxInCarton;
      const totalNetSales = salesEntry.amount;

      let orderBoxes = 0;
      let dcBoxes = 0;
      for (const clientId of clientIds) {
        orderBoxes +=
          orderByClientProduct.get(clientProductKey(clientId, productId))
            ?.carton || 0;
        dcBoxes +=
          dcByClientProduct.get(clientProductKey(clientId, productId))
            ?.carton || 0;
      }
      const totalOrderUnits = orderBoxes / boxInCarton;
      const totalDCUnits = dcBoxes / boxInCarton;

      rows.push({
        OrderBooker: text(booker.OrderBookerName),
        ZSM: text(zsm?.ZsmName) || "-",
        Zone: text(zone?.ZoneName) || "-",
        Region: text(region?.RegionName) || "-",
        SKUCode: text(product.code),
        SKU: text(product.ProductName),
        Target: round2(targetCartons),
        SalesBox: round2(salesInUnits),
        OrderBox: round2(totalOrderUnits),
        DCBox: round2(totalDCUnits),
        RemainOrders: round2(totalOrderUnits - totalDCUnits),
        NetSales: round2(totalNetSales),
        SalesAchievement: achievementPct(salesInUnits, targetCartons),
        OrderAchievement: achievementPct(totalOrderUnits, targetCartons),
        DCAchievement: achievementPct(totalDCUnits, targetCartons),
        orderBookerId: bookerId,
        productId,
      });
    }
  }

  const filtered = rows.filter((row) => matchesSearch(row, filters.search));
  filtered.sort((a, b) => compare(a, b, filters.sortBy, filters.sortDir));
  filtered.forEach((row, index) => {
    row.id = index + 1;
  });

  return { rows: filtered, period: { startDate, endDate } };
};

export const orderBookerAchievementService = async (filters = {}, user) => {
  const page = filters.page || 1;
  const limit = filters.limit || orderBookerAchievementDefaultLimit;
  const built = await buildOrderBookerAchievementRows(filters, user);
  const totals = sumTotals(built.rows);
  const start = (page - 1) * limit;
  const pageRows = built.rows.slice(start, start + limit).map((row) => {
    const { orderBookerId, productId, ...publicRow } = row;
    return publicRow;
  });

  return {
    status: true,
    hasData: built.rows.length > 0,
    message: built.rows.length
      ? labels.orderBookerAchievementFetchedSuccessfully
      : "No order booker achievement rows found for the selected filters.",
    meta: {
      companyName: labels.companyName || "Pearl Dynamics",
      reportTitle:
        labels.orderBookerAchievementReportTitle ||
        "Order Booker Achievement Report (With Order & DC)",
      generatedAt: new Date().toISOString(),
      month: filters.month,
      startDate: built.period.startDate,
      endDate: built.period.endDate,
      storeId: filters.storeId || orderBookerAchievementDefaultStoreId,
    },
    data: pageRows,
    rows: pageRows,
    page,
    limit,
    total: built.rows.length,
    totals,
    period: built.period,
  };
};

export const orderBookerAchievementExportService = async (filters, res, user) => {
  const built = await buildOrderBookerAchievementRows(filters, user);
  const totals = sumTotals(built.rows);
  const writer = createOrderBookerAchievementWriter(
    filters.format || "xlsx",
    res,
  );
  const publicRows = built.rows.map((row) => {
    const { orderBookerId, productId, ...publicRow } = row;
    return publicRow;
  });

  for (let i = 0; i < publicRows.length; i += orderBookerAchievementExportBatch) {
    await writer.write(
      publicRows.slice(i, i + orderBookerAchievementExportBatch),
    );
  }

  await writer.end({
    total: publicRows.length,
    totals,
    totalsRow: {
      OrderBooker: "TOTAL",
      Target: totals.totalTarget,
      SalesBox: totals.totalSales,
      OrderBox: totals.totalOrder,
      DCBox: totals.totalDC,
      RemainOrders: totals.totalRemain,
      NetSales: totals.totalNetSales,
    },
  });
};
