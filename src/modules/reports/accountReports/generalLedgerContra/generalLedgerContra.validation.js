import { z } from "zod";
import { labels } from "../../../../labels/index.js";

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

const listInput = (schema) =>
  z.preprocess((value) => {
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
            schema.safeParse(id).success,
        ),
      ),
    ];
  }, z.array(schema).default([]));

export const generalLedgerContraQuerySchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    Account: listInput(objectId),
    accountIds: listInput(objectId).optional(),
    Store: listInput(storeId),
    storeIds: listInput(storeId).optional(),
    ContraAccount: z.preprocess(idText, z.string().trim().optional()),
    contraAccountId: z.preprocess(idText, z.string().trim().optional()),
  })
  .superRefine((value, ctx) => {
    if (!value.startDate || !value.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: labels.generalLedgerContraDatesRequired,
        path: ["startDate"],
      });
    }
    if (value.startDate && value.endDate && value.startDate > value.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "endDate must be on or after startDate",
        path: ["endDate"],
      });
    }
  })
  .transform((value) => {
    const accountIds =
      (Array.isArray(value.Account) && value.Account.length
        ? value.Account
        : value.accountIds) || [];
    const storeIds =
      (Array.isArray(value.Store) && value.Store.length
        ? value.Store
        : value.storeIds) || [];
    const contra = String(value.ContraAccount || value.contraAccountId || "").trim();
    return {
      startDate: value.startDate,
      endDate: value.endDate,
      accountIds,
      storeIds,
      contraAccountId: objectId.safeParse(contra).success ? contra : "",
    };
  });
