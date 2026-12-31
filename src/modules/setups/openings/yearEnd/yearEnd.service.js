import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { Product } from "../../../../model/product.model.js";
import { writeActivityLog } from "../../../../utils/activityLog.js";
import {
  normalizeAdministrativeAccounts,
  resolveAdminAccountId,
} from "../../../../utils/administrativeAccounts.js";
import { primaryStoreLocationId } from "../../../../utils/storeLocations.js";
import { Administrative } from "../../accountSetups/administrative/administrative.model.js";
import { Store } from "../../userSetups/store/store.model.js";
import { AccountOpening } from "../accountOpening/accountOpening.model.js";
import { OpeningInventory } from "../openingInventory/openingInventory.model.js";
import {
  buildNewYearOpenings,
  estimateOpeningCounts,
  writeNewYearOpenings,
} from "./yearEnd.openings.js";
import { isYmd, nextYearRange, toYmd } from "./yearEnd.dates.js";
import {
  computeYearEndStockClosing,
  stockRowsToInventoryLines,
} from "./yearEnd.stockClosing.js";

/** Prefer active rows; softDelete is no longer a product concept. */
const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

const normalizeFyRange = (start, end) => ({
  oldStartDate: toYmd(start) || String(start || "").trim(),
  oldEndDate: toYmd(end) || String(end || "").trim(),
});

const loadYearMeta = async (rawStart, rawEnd) => {
  const oldStartDate = toYmd(rawStart) || String(rawStart || "").trim();
  const oldEndDate = toYmd(rawEnd) || String(rawEnd || "").trim();
  if (!isYmd(oldStartDate) || !isYmd(oldEndDate)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.yearEndDatesRequired);
  }
  const yearDoc = await OpeningInventory.findOne({
    DateStart: oldStartDate,
    DateEnd: oldEndDate,
    ...notDeleted,
  })
    .select("_id DateStart DateEnd Status")
    .lean();
  if (!yearDoc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.yearEndYearNotFound);
  }
  const { newStartDate, newEndDate } = nextYearRange(oldStartDate, oldEndDate);
  if (!newStartDate || !newEndDate) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.yearEndDatesRequired);
  }
  const [alreadyHasNewInventory, alreadyHasNewAccountOpening] =
    await Promise.all([
      OpeningInventory.exists({
        DateStart: newStartDate,
        DateEnd: newEndDate,
        ...notDeleted,
      }),
      AccountOpening.exists({
        DateStart: newStartDate,
        DateEnd: newEndDate,
        ...notDeleted,
      }),
    ]);
  return {
    yearDoc,
    newStartDate,
    newEndDate,
    alreadyHasNewInventory: Boolean(alreadyHasNewInventory),
    alreadyHasNewAccountOpening: Boolean(alreadyHasNewAccountOpening),
  };
};

const loadProductsAndStores = async () => {
  const [products, stores] = await Promise.all([
    Product.find(notDeleted)
      .select("_id ProductName TPPurchase Location")
      .lean(),
    Store.find(notDeleted).select("_id StoreName Location name").lean(),
  ]);
  const productsById = new Map(
    products.map((p) => [String(p._id), p]),
  );
  const storesById = new Map(stores.map((s) => [String(s._id), s]));
  return { productsById, storesById };
};

const loadAdminControlAccounts = async () => {
  const raw = await Administrative.findOne().lean();
  const admin = normalizeAdministrativeAccounts(raw || {});
  return {
    vendorAccountId: resolveAdminAccountId(admin, "vendors") || "",
    clientAccountId: resolveAdminAccountId(admin, "customers") || "",
  };
};

export const yearEndYearsService = async () => {
  const years = await OpeningInventory.find(notDeleted)
    .select("DateStart DateEnd Status")
    .sort({ DateStart: -1 })
    .lean();
  return years.map((y) => ({
    value: `${y.DateStart}|${y.DateEnd}`,
    label: `${y.DateStart} → ${y.DateEnd}`,
    DateStart: y.DateStart,
    DateEnd: y.DateEnd,
    Status: y.Status,
    newStartDate: nextYearRange(y.DateStart, y.DateEnd).newStartDate,
    newEndDate: nextYearRange(y.DateStart, y.DateEnd).newEndDate,
  }));
};

export const yearEndPreviewService = async (query) => {
  const { oldStartDate, oldEndDate } = normalizeFyRange(
    query.oldStartDate,
    query.oldEndDate,
  );
  const metaPack = await loadYearMeta(oldStartDate, oldEndDate);
  const [{ productsById, storesById }, adminAccounts] = await Promise.all([
    loadProductsAndStores(),
    loadAdminControlAccounts(),
  ]);

  const stock = await computeYearEndStockClosing({
    startDate: oldStartDate,
    endDate: oldEndDate,
    productsById,
    storesById,
  });

  // Fill location from store when dump omitted it
  for (const row of stock.rows) {
    if (!row.location || row.location === "Unknown") {
      const store = storesById.get(String(row.storeId));
      row.location = String(primaryStoreLocationId(store) || "");
      if (!row.storeName) {
        row.storeName = String(store?.StoreName || store?.name || "");
      }
    }
    if (!row.productName) {
      const product = productsById.get(String(row.productId));
      row.productName = String(product?.ProductName || "");
    }
  }

  const openingEstimates = await estimateOpeningCounts({
    oldStartDate,
    oldEndDate,
    vendorAccountId: adminAccounts.vendorAccountId,
    clientAccountId: adminAccounts.clientAccountId,
  });

  return {
    meta: {
      oldStartDate,
      oldEndDate,
      newStartDate: metaPack.newStartDate,
      newEndDate: metaPack.newEndDate,
      alreadyHasNewInventory: metaPack.alreadyHasNewInventory,
      alreadyHasNewAccountOpening: metaPack.alreadyHasNewAccountOpening,
    },
    stock,
    openingEstimates,
    notes: [
      "Only Fresh (Post) stock remaining rolls into next-year Opening Inventory (includes stock added late in the closed year).",
      "GL vouchers in the closed year (Date BSON or string) roll into Account/Client/Vendor/Transporter openings.",
      "Balance-sheet accounts with AccountCode starting 1 or 2 roll forward; P&L is not auto-closed into Retained Earnings.",
      "Re-run commit after late closed-year entries to refresh next-year openings (overwrite).",
      "After commit, set the new year active on Financial Year if required.",
      metaPack.alreadyHasNewInventory || metaPack.alreadyHasNewAccountOpening
        ? "Warning: next-year openings already exist and will be overwritten on commit."
        : "",
    ].filter(Boolean),
  };
};

export const yearEndCommitService = async (body, userId) => {
  const {
    vendorOpeningData = [],
    sundryCreditorAccountData = [],
  } = body;
  const { oldStartDate, oldEndDate } = normalizeFyRange(
    body.oldStartDate,
    body.oldEndDate,
  );

  const metaPack = await loadYearMeta(oldStartDate, oldEndDate);
  const { newStartDate, newEndDate } = metaPack;
  const [{ productsById, storesById }, adminAccounts] = await Promise.all([
    loadProductsAndStores(),
    loadAdminControlAccounts(),
  ]);

  const stock = await computeYearEndStockClosing({
    startDate: oldStartDate,
    endDate: oldEndDate,
    productsById,
    storesById,
  });
  for (const row of stock.rows) {
    if (!row.location) {
      const store = storesById.get(String(row.storeId));
      row.location = String(primaryStoreLocationId(store) || "");
    }
  }

  const inventoryLines = stockRowsToInventoryLines(stock.rows, {
    productsById,
  });
  if (!inventoryLines.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.yearEndNoRemainingStock,
    );
  }

  const openings = await buildNewYearOpenings({
    oldStartDate,
    oldEndDate,
    vendorAccountId: adminAccounts.vendorAccountId,
    clientAccountId: adminAccounts.clientAccountId,
    vendorOpeningData,
    sundryCreditorAccountData,
  });

  const writeYearEndDocs = async (session) => {
    const opts = session ? { session } : {};
    await OpeningInventory.deleteMany(
      { DateStart: newStartDate, DateEnd: newEndDate },
      opts,
    );
    // Closed until ops set active on /FinancialYear (do not auto-switch FY)
    const created = await OpeningInventory.create(
      [
        {
          DateStart: newStartDate,
          DateEnd: newEndDate,
          InvoetoryData: inventoryLines,
          Status: "Closed",
          createdBy: userId,
        },
      ],
      opts,
    );
    const openingStatsInner = await writeNewYearOpenings({
      newStartDate,
      newEndDate,
      accountsData: openings.accountsData,
      clientData: openings.clientData,
      vendorData: openings.vendorData,
      transporterData: openings.transporterData,
      userId,
      session,
    });
    return { inventory: created[0], openingStats: openingStatsInner };
  };

  // Prefer atomic txn; fall back when Mongo is not a replica set.
  let inventory;
  let openingStats;
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    ({ inventory, openingStats } = await writeYearEndDocs(session));
    await session.commitTransaction();
  } catch (error) {
    try {
      await session.abortTransaction();
    } catch {
      /* ignore abort errors */
    }
    const message = String(error?.message || error || "");
    if (/replica set|transaction numbers are only allowed/i.test(message)) {
      ({ inventory, openingStats } = await writeYearEndDocs(null));
    } else {
      throw error;
    }
  } finally {
    session.endSession();
  }

  const stats = {
    inventoryLines: inventoryLines.length,
    remainingBoxes: stock.totals.remainingBoxes,
    valueExclGst: stock.totals.valueExclGst,
    ...openingStats,
    systemVouchersCreated: 0,
  };

  await writeActivityLog({
    userId,
    action: "create",
    page: "Year End Procedure",
    refNumber: `${oldStartDate}_${newStartDate}`,
    responseStatus: 200,
    payload: {
      oldStartDate,
      oldEndDate,
      newStartDate,
      newEndDate,
      inventoryId: String(inventory._id),
      stats,
    },
  });

  return {
    success: true,
    inventoryId: String(inventory._id),
    newStartDate,
    newEndDate,
    stats,
    nextSteps: {
      openingInventoryView: `/OpeningInventoryView/${inventory._id}`,
      financialYear: "/FinancialYear",
      note: "Set the new financial year active after verifying Opening Inventory.",
    },
  };
};
