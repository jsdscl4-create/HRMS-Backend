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
  if (Array.isArray(value)) list = value.map(idText);
  else if (value != null && value !== "") {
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

const optCode = z.preprocess((value) => {
  const text = String(value ?? "").trim();
  return text || undefined;
}, z.string().trim().min(1).optional());

const boolish = z.preprocess((value) => {
  if (typeof value === "boolean") return value;
  const text = String(value ?? "")
    .trim()
    .toLowerCase();
  return text === "true" || text === "1" || text === "yes" || text === "opening";
}, z.boolean().default(false));

export const trialBalanceReportSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    fromAccountCode: optCode,
    toAccountCode: optCode,
    fromAccount: optCode,
    toAccount: optCode,
    stage: z.string().trim().optional(),
    balanceMode: z.enum(["full", "opening"]).optional(),
    openingOnly: boolish.optional(),
    storeIds: storeIdsInput,
    stores: storeIdsInput.optional(),
    Store: z.string().trim().optional(),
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
    const startDate = value.startDate || value.dateFrom;
    const endDate = value.endDate || value.dateTo;
    const fromCsv = String(value.Store || "")
      .split(",")
      .map((s) => s.trim())
      .filter((id) => storeId.safeParse(id).success);
    const storeIds =
      (Array.isArray(value.storeIds) && value.storeIds.length
        ? value.storeIds
        : null) ||
      (Array.isArray(value.stores) && value.stores.length
        ? value.stores
        : null) ||
      fromCsv;

    const openingOnly =
      value.balanceMode === "opening" || Boolean(value.openingOnly);

    const stageRaw = String(value.stage || "").trim();
    const stage =
      !stageRaw || stageRaw === "StageAll" || stageRaw === "0"
        ? ""
        : stageRaw.replace(/^Stage/i, "");

    return {
      startDate,
      endDate,
      fromAccountCode: value.fromAccountCode || value.fromAccount || "",
      toAccountCode: value.toAccountCode || value.toAccount || "",
      stage,
      openingOnly,
      storeIds: [...new Set(storeIds || [])],
    };
  });
