import { z } from "zod";
import {
  orderBookerAchievementDefaultLimit,
  orderBookerAchievementDefaultStoreId,
  orderBookerAchievementMaxLimit,
  orderBookerAchievementSortFields,
} from "../../../../constants/OrderBookerAchievement.constants.js";

const month = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}$/, "Use YYYY-MM");

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const idList = z.preprocess((value) => {
  if (Array.isArray(value)) {
    return value.map((entry) => String(entry).trim()).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  return [];
}, z.array(objectId));

const pickIds = (value, ...keys) => {
  for (const key of keys) {
    if (Array.isArray(value[key]) && value[key].length) return value[key];
  }
  return [];
};

const filters = {
  month,
  orderBookerIds: idList.default([]),
  productIds: idList.default([]),
  storeId: objectId.default(orderBookerAchievementDefaultStoreId),
  search: z.string().trim().max(120).default(""),
};

export const orderBookerAchievementQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(orderBookerAchievementMaxLimit)
      .default(orderBookerAchievementDefaultLimit),
    sortBy: z.enum(orderBookerAchievementSortFields).default("OrderBooker"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .transform((value) => ({
    month: value.month,
    orderBookerIds: pickIds(value, "orderBookerIds"),
    productIds: pickIds(value, "productIds"),
    storeId: value.storeId || orderBookerAchievementDefaultStoreId,
    search: value.search,
    page: value.page,
    limit: value.limit,
    sortBy: value.sortBy,
    sortDir: value.sortDir,
  }));

export const orderBookerAchievementExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(orderBookerAchievementSortFields).default("OrderBooker"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .transform((value) => ({
    month: value.month,
    orderBookerIds: pickIds(value, "orderBookerIds"),
    productIds: pickIds(value, "productIds"),
    storeId: value.storeId || orderBookerAchievementDefaultStoreId,
    search: value.search,
    format: value.format,
    sortBy: value.sortBy,
    sortDir: value.sortDir,
  }));
