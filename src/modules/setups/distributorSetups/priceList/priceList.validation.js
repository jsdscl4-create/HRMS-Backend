import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const optionalDate = z.string().trim().optional();

const priceListLineSchema = z
  .object({
    Product: objectId("Product"),
    TPSale: z.coerce.number({ message: "TPSale is required!" }),
    T0: z.coerce.number({ message: "T0 is required!" }),
    ClaimableScheme: z.preprocess(
      (value) => (value === "" || value === null ? undefined : value),
      z.coerce.number().optional(),
    ),
    UnclaimableScheme: z.preprocess(
      (value) => (value === "" || value === null ? undefined : value),
      z.coerce.number().optional(),
    ),
    SchemeStartDate: z
      .string({ message: "SchemeStartDate is required!" })
      .trim()
      .min(1, "SchemeStartDate is required!"),
    SchemeEndDate: z
      .string({ message: "SchemeEndDate is required!" })
      .trim()
      .min(1, "SchemeEndDate is required!"),
    IsSchemeRS: z.coerce.boolean().optional().default(true),
    Scheme: z.coerce.number({ message: "Scheme is required!" }),
    isSchemeBox: z.coerce.boolean().optional().default(false),
    schemeBox: z.coerce.number().optional().default(0),
    onBox: z.coerce.number().optional().default(0),
    "Discount%": z.coerce.number({ message: "Discount% is required!" }),
    Net: z.coerce.number({ message: "Net is required!" }),
  })
  .passthrough();

const priceListBody = {
  PriceListDate: z.string({ message: "PriceListDate is required!" }).trim().min(1, "PriceListDate is required!"),
  PriceListName: z.string({ message: "PriceListName is required!" }).trim().min(1, "PriceListName is required!"),
  PriceListData: z
    .array(priceListLineSchema, { message: "PriceListData is required!" })
    .min(1, "PriceListData is required!"),
  PriceListStatus: z
    .string({ message: "PriceListStatus is required!" })
    .trim()
    .min(1, "PriceListStatus is required!"),
  SchemeDateFrom: optionalDate,
  SchemeDateTo: optionalDate,
};

const schemeDateRule = (data, ctx) => {
  const from = data.SchemeDateFrom;
  const to = data.SchemeDateTo;
  if (!from && !to) return;
  if (!from || !to) {
    ctx.addIssue({
      code: "custom",
      path: [from ? "SchemeDateTo" : "SchemeDateFrom"],
      message: from
        ? "SchemeDateTo is required!"
        : "SchemeDateFrom is required!",
    });
    return;
  }
  const start = new Date(from);
  const end = new Date(to);
  if (
    Number.isFinite(start.getTime()) &&
    Number.isFinite(end.getTime()) &&
    start >= end
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["SchemeDateFrom"],
      message: "SchemeDateFrom must be smaller than SchemeDateTo!",
    });
  }
};

export const createPriceListSchema = z
  .object(priceListBody)
  .superRefine(schemeDateRule);

export const updatePriceListSchema = z
  .object({
    priceListId: objectId("Price list id"),
    ...priceListBody,
  })
  .superRefine(schemeDateRule);
