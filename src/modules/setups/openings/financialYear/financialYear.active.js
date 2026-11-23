import mongoose from "mongoose";
import { OpeningInventory } from "../openingInventory/openingInventory.model.js";

const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

const ACTIVE_STATUSES = ["Open", "Active"];

/** Avoid CastError when querying Status with `$in` (sanitizeFilter). */
const activeStatusFilter = {
  Status: mongoose.trusted({ $in: ACTIVE_STATUSES }),
};

export const formatFinancialYear = (doc) => {
  if (!doc) return null;
  const startDate = doc.DateStart || doc.startDate || "";
  const endDate = doc.DateEnd || doc.endDate || "";
  const status = doc.Status || doc.status || "";
  return {
    _id: String(doc._id),
    startDate,
    endDate,
    status,
    label: `${startDate} to ${endDate}`,
    isActive: ACTIVE_STATUSES.includes(status),
  };
};

export const getActiveFinancialYear = async () => {
  const activeYear = await OpeningInventory.findOne({
    ...activeStatusFilter,
    ...notDeleted,
  })
    .sort({ DateStart: -1 })
    .select("_id DateStart DateEnd Status")
    .lean();
  return formatFinancialYear(activeYear);
};

/**
 * Validate that dateValue (YYYY-MM-DD or parseable) falls in the active FY.
 * Uses string compare for YYYY-MM-DD to avoid timezone shift.
 */
export const validateFinancialYear = async (dateValue) => {
  if (!dateValue) {
    return {
      valid: false,
      message: "Date is required for financial year validation",
    };
  }

  const raw = String(dateValue).trim();
  const dateStr = /^\d{4}-\d{2}-\d{2}/.test(raw)
    ? raw.slice(0, 10)
    : (() => {
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) return "";
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
      })();

  if (!dateStr) {
    return { valid: false, message: "Invalid date format" };
  }

  const activeYear = await getActiveFinancialYear();
  if (!activeYear) {
    return {
      valid: false,
      message:
        "No active Financial Year found. Please set an active Financial Year first.",
    };
  }

  if (dateStr < activeYear.startDate || dateStr > activeYear.endDate) {
    return {
      valid: false,
      message: `Transaction date is outside the active Financial Year (${activeYear.label}). You can only make entries between ${activeYear.startDate} and ${activeYear.endDate}.`,
      activeYear,
    };
  }

  return { valid: true, activeYear };
};

export { notDeleted, ACTIVE_STATUSES, activeStatusFilter };
