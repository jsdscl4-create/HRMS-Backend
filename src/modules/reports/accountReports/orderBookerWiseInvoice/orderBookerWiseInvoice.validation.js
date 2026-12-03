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

const wiseEnum = z.enum(["Client", "OrderBooker", "client", "orderBooker"]);

export const orderBookerWiseInvoiceSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    wise: z.preprocess(
      (value) => {
        const text = String(value ?? "OrderBooker").trim();
        if (text.toLowerCase() === "client") return "Client";
        return "OrderBooker";
      },
      wiseEnum.default("OrderBooker"),
    ),
    // Keep legacy typo `clinet` + modern `client` / `clientId`.
    clinet: z.preprocess(idText, z.string().optional()),
    client: z.preprocess(idText, z.string().optional()),
    clientId: z.preprocess(idText, z.string().optional()),
    OrderBooker: z.preprocess(idText, z.string().optional()),
    orderBookerId: z.preprocess(idText, z.string().optional()),
    printedBy: z.preprocess(idText, z.string().optional()),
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

    const wise = String(value.wise || "OrderBooker");
    if (wise === "Client") {
      const clientId = value.clientId || value.client || value.clinet || "";
      if (!objectId.safeParse(clientId).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "clientId is required for Client wise",
          path: ["clientId"],
        });
      }
    } else {
      const bookerId = value.orderBookerId || value.OrderBooker || "";
      if (!objectId.safeParse(bookerId).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "orderBookerId is required for OrderBooker wise",
          path: ["orderBookerId"],
        });
      }
    }
  })
  .transform((value) => {
    const wise =
      String(value.wise || "OrderBooker").toLowerCase() === "client"
        ? "Client"
        : "OrderBooker";
    return {
      startDate: value.startDate || value.dateFrom,
      endDate: value.endDate || value.dateTo,
      wise,
      clientId: String(
        value.clientId || value.client || value.clinet || "",
      ).trim(),
      orderBookerId: String(
        value.orderBookerId || value.OrderBooker || "",
      ).trim(),
      printedBy: String(value.printedBy || "").trim(),
    };
  });
