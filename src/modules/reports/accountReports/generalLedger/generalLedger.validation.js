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

/** Store ids: ObjectId hex or Head Office `"0"`. */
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
        (id) => id && id !== "undefined" && id !== "null" && storeId.safeParse(id).success,
      ),
    ),
  ];
}, z.array(storeId).default([]));

const accountIdsInput = z.preprocess((value) => {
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
      list.filter((id) => id && objectId.safeParse(id).success),
    ),
  ];
}, z.array(objectId).default([]));

const optCode = z.preprocess((value) => {
  const text = String(value ?? "").trim();
  return text || undefined;
}, z.string().trim().min(1).optional());

export const generalLedgerReportSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    fromAccountCode: optCode,
    toAccountCode: optCode,
    accountIds: accountIdsInput,
    storeIds: storeIdsInput,
    stores: storeIdsInput.optional(),
    Store: z.string().trim().optional(),
    stage: z
      .enum(["0", "1", "2", "3", "4", "StageAll", "Stage1", "Stage2", "Stage3", "Stage4"])
      .optional(),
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

    return {
      startDate,
      endDate,
      fromAccountCode: value.fromAccountCode || "",
      toAccountCode: value.toAccountCode || "",
      accountIds: value.accountIds || [],
      storeIds: [...new Set(storeIds || [])],
      stage: value.stage || "0",
    };
  });
