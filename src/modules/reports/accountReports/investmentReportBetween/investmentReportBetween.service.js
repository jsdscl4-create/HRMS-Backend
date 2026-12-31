import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { rowMatchesReportStores } from "../../../../utils/reportScope.js";
import { InvestmentReportBetweenRepository } from "./investmentReportBetween.repository.js";

const repo = new InvestmentReportBetweenRepository();

const toYmdLocal = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const eachReportDay = (startDate, endDate) => {
  const days = [];
  const cursor = new Date(`${startDate}T00:00:00`);
  const last = new Date(`${endDate}T00:00:00`);
  if (
    Number.isNaN(cursor.getTime()) ||
    Number.isNaN(last.getTime()) ||
    cursor > last
  ) {
    return days;
  }
  while (cursor <= last) {
    const year = cursor.getFullYear();
    const month = String(cursor.getMonth() + 1).padStart(2, "0");
    const day = String(cursor.getDate()).padStart(2, "0");
    days.push({
      iso: `${year}-${month}-${day}`,
      label: `${day}-${month}-${String(year).slice(2)}`,
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
};

const normName = (value) =>
  String(value || "")
    .trim()
    .toLowerCase();

/**
 * Investment Report Between — day×store Purchase/Sale + frozen snapshot metrics.
 * Never writes SavedInvestmentReport.
 *
 * Snapshot source of truth is JS-ERP collection `savedinvestmentreports`.
 * If none exists, still return Purchase/Sale day rows (Receivable/Ledger/Stock = 0)
 * — same soft behaviour as old InvestmentReportPopup Between.
 */
export const investmentReportBetweenService = async (body) => {
  const { startDate, endDate, baseDate = "" } = body;

  let saved = null;
  if (baseDate) {
    saved = await repo.findSavedByDate(baseDate);
  } else {
    saved = await repo.findSavedByDate(toYmdLocal());
    if (!saved?.rows?.length) {
      saved = await repo.findLatestSaved();
    }
  }

  const stores = (await repo.findActiveStores()).filter((store) =>
    rowMatchesReportStores(store._id, body),
  );
  const nameById = new Map(
    stores.map((store) => [String(store._id), store.StoreName || ""]),
  );

  let savedRows = Array.isArray(saved?.rows) ? saved.rows : [];
  let snapshotWarning = "";

  // Old Between: no snapshot → still show Purchase/Sale with zero investment cols.
  if (!savedRows.length) {
    savedRows = stores.map((store, index) => ({
      id: index + 1,
      storeId: String(store._id),
      name: store.StoreName || "",
      total: 0,
      payable: 0,
      stockValue: 0,
    }));
    snapshotWarning = labels.investmentReportBetweenNoSnapshot;
  }

  const baseByStoreId = new Map();
  const baseByName = new Map();
  for (const row of savedRows) {
    const name = String(row?.name || "").trim();
    const storeId = String(row?.storeId || "").trim();
    if (storeId) baseByStoreId.set(storeId, row);
    if (name) baseByName.set(normName(name), row);
  }

  /** Prefer snapshot rows (order preserved), then any active store not in snapshot. */
  const storeList = [];
  const seenNames = new Set();

  for (const row of savedRows) {
    const name = String(row?.name || "").trim();
    if (!name) continue;
    const key = normName(name);
    seenNames.add(key);
    const matched = stores.find(
      (store) => normName(store.StoreName) === key,
    );
    storeList.push({
      id: String(row.storeId || matched?._id || ""),
      name,
    });
  }

  for (const store of stores) {
    const key = normName(store.StoreName);
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    storeList.push({
      id: String(store._id),
      name: store.StoreName || "",
    });
  }

  const [purchaseMap, saleMap] = await Promise.all([
    repo.purchaseByDayStore(startDate, endDate),
    repo.saleByDayStore(startDate, endDate),
  ]);

  const calendarDays = eachReportDay(startDate, endDate);
  const days = calendarDays.map((day) => {
    let dayPurchase = 0;
    let daySale = 0;
    const dayStores = storeList.map((store) => {
      const storeId = String(store.id || "");
      const base =
        (storeId && baseByStoreId.get(storeId)) ||
        baseByName.get(normName(store.name)) ||
        null;

      const purchase = money(
        purchaseMap.get(`${day.iso}|${storeId}`) || 0,
      );
      const sale = money(saleMap.get(`${day.iso}|${storeId}`) || 0);
      const receivable = money(base?.total);
      const ledger = money(base?.payable);
      const stock = money(base?.stockValue);
      const investment = money(receivable + ledger + stock);

      dayPurchase = money(dayPurchase + purchase);
      daySale = money(daySale + sale);

      return {
        storeId,
        name: store.name || nameById.get(storeId) || "Store",
        purchase,
        sale,
        receivable,
        ledger,
        stock,
        investment,
      };
    });

    return {
      iso: day.iso,
      label: day.label,
      stores: dayStores,
      totals: { purchase: dayPurchase, sale: daySale },
    };
  });

  return {
    meta: {
      startDate,
      endDate,
      baseReportDate: saved?.reportDate || "",
      baseUpdatedAt: saved?.updatedAt || saved?.createdAt || null,
      storeCount: storeList.length,
      dayCount: days.length,
      snapshotWarning: snapshotWarning || undefined,
    },
    days,
  };
};
