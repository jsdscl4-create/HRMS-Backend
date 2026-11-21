import { z } from "zod";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const idText = (value) => {
  if (value == null || value === "") return "";
  if (typeof value === "object") {
    return String(value.value ?? value._id ?? "").trim();
  }
  return String(value).trim();
};

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const storeId = z
  .string()
  .trim()
  .refine((value) => value === "0" || objectId.safeParse(value).success, {
    message: "Invalid store id",
  });

const storeIdsInput = z.preprocess((value) => {
  let list = [];
  if (Array.isArray(value)) {
    list = value.map(idText);
  } else if (value != null && value !== "") {
    list = String(value)
      .split(",")
      .map((item) => item.trim());
  }
  return [
    ...new Set(
      list.filter(
        (id) =>
          id &&
          id !== "undefined" &&
          id !== "null" &&
          storeId.safeParse(id).success,
      ),
    ),
  ];
}, z.array(storeId).default([]));

export const cashBookReportSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    accountId: z.preprocess(idText, objectId),
    Account: z.preprocess(idText, z.string().optional()),
    storeIds: storeIdsInput,
    store: storeIdsInput.optional(),
  })
  .superRefine((value, ctx) => {
    const startDate = value.startDate || value.dateFrom || "";
    const endDate = value.endDate || value.dateTo || "";
    const accountId = value.accountId || value.Account || "";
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
    if (!accountId || !objectId.safeParse(accountId).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "accountId is required",
        path: ["accountId"],
      });
    }
  })
  .transform((value) => {
    const storeIds =
      (Array.isArray(value.storeIds) && value.storeIds.length
        ? value.storeIds
        : null) ||
      (Array.isArray(value.store) && value.store.length ? value.store : null) ||
      [];
    return {
      startDate: value.startDate || value.dateFrom,
      endDate: value.endDate || value.dateTo,
      accountId: value.accountId || value.Account,
      storeIds: [...new Set(storeIds)],
    };
  });

export const cashBookAccountsQuerySchema = z.object({
  search: z.preprocess(
    (value) => String(value ?? "").trim(),
    z.string().optional().default(""),
  ),
  limit: z.preprocess((value) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 50;
    return Math.min(Math.floor(n), 200);
  }, z.number().int().positive().default(50)),
});
