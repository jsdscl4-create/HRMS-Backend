import { z } from "zod";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const csvList = (value) => {
  if (value == null || value === "") return [];
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => String(item ?? "").split(","))
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === "object") {
    const single = String(value.value ?? value._id ?? "").trim();
    return single ? [single] : [];
  }
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

const boolish = (value) => {
  if (value === true || value === false) return value;
  const text = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!text) return undefined;
  if (["1", "true", "yes", "y"].includes(text)) return true;
  if (["0", "false", "no", "n"].includes(text)) return false;
  return undefined;
};

const intish = (value, fallback) => {
  const n = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(n) ? n : fallback;
};

export const logReportQuerySchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    userIds: z.preprocess(csvList, z.array(z.string()).optional()),
    actions: z.preprocess(csvList, z.array(z.string()).optional()),
    pageModule: z.string().trim().optional(),
    Page: z.string().trim().optional(),
    q: z.string().trim().optional(),
    search: z.string().trim().optional(),
    enrichReceipts: z.preprocess(boolish, z.boolean().optional()),
    includePayload: z.preprocess(boolish, z.boolean().optional()),
    export: z.preprocess(boolish, z.boolean().optional()),
    page: z.preprocess((v) => intish(v, 1), z.number().int().min(1).optional()),
    limit: z.preprocess(
      (v) => intish(v, 50),
      z.number().int().min(1).max(10000).optional(),
    ),
    sort: z.string().trim().optional(),
  })
  .superRefine((value, ctx) => {
    const startDate = value.startDate || value.dateFrom || "";
    const endDate = value.endDate || value.dateTo || "";
    if (!startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "startDate is required",
        path: ["startDate"],
      });
    }
    if (!endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "endDate is required",
        path: ["endDate"],
      });
    }
    if (startDate && endDate && startDate > endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "endDate must be on or after startDate",
        path: ["endDate"],
      });
    }
  })
  .transform((value) => {
    const isExport = value.export === true;
    const limitRaw = value.limit ?? (isExport ? 10000 : 50);
    const limit = Math.min(isExport ? 10000 : 200, Math.max(1, limitRaw));
    return {
      startDate: value.startDate || value.dateFrom,
      endDate: value.endDate || value.dateTo,
      userIds: value.userIds || [],
      actions: value.actions || [],
      pageModule: value.pageModule || value.Page || "",
      q: value.q || value.search || "",
      enrichReceipts: value.enrichReceipts !== false,
      includePayload: value.includePayload === true,
      export: isExport,
      page: value.page || 1,
      limit,
      sort: value.sort || "createdAt:desc",
    };
  });
