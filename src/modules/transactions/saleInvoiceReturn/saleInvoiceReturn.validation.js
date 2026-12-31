import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

// null / "" → 0 (frontend null bhej sakta hai)
const num = (label) =>
  z.preprocess(
    (v) => (v === null || v === "" || v === undefined ? 0 : v),
    z.coerce.number({ message: `${label} must be a number` }).default(0),
  );

// Excel serial (45979) ya "YYYY-MM-DD" dono accept
const toDateString = (value) => {
  if (value === null || value === undefined || value === "") return value;
  if (typeof value === "number" || (/^\d+$/.test(String(value)) && String(value).length <= 6)) {
    const serial = Number(value);
    if (!Number.isFinite(serial)) return value;
    const date = new Date((serial - 25569) * 86400 * 1000);
    return date.toISOString().slice(0, 10);
  }
  return String(value).trim();
};

const salesReturnLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    product: objectId("Product"),
    totalBox: z.coerce
      .number({ message: "Total box must be a number" })
      .positive("Total box must be greater than 0"),
    unit: num("Unit"),
    box: num("Box"),
    TotalValueExclGst: num("Total value excl gst"),
    Gst: num("Gst"),
    GrossAmntinclGst: num("Gross amount incl gst"),
    AdvanceTax: num("Advance tax"),
    diBspass: num("Di bspass"),
    RToffer: num("RT offer"),
    WToffer: num("WT offer"),
    RpDrive: num("Rp drive"),
    WHOLESALEDEAL: num("Wholesale deal"),
    discount: num("Discount"),
    // Legacy — Sales Return ignores TTS (FE always sends 0).
    TTS: num("TTS"),
    ValueAfterDis: num("Value after discount"),
    netAmunt: num("Net amount"),
  })
  .passthrough();

const toBool = (value) => {
  if (value === true || value === false) return value;
  if (value === 1 || value === "1" || value === "true" || value === "True") {
    return true;
  }
  if (value === 0 || value === "0" || value === "false" || value === "False") {
    return false;
  }
  if (value === null || value === undefined || value === "") return false;
  return Boolean(value);
};

const salesInvoiceReturnBody = {
  Client: objectId("Client"),
  isDistributor: z.preprocess(toBool, z.boolean()).optional().default(false),
  Store: objectId("Store"),
  Location: objectId("Location"),
  SalesInvoiceReturnDate: z.preprocess(
    toDateString,
    z
      .string({ message: "SalesInvoiceReturnDate is required!" })
      .trim()
      .min(1, "SalesInvoiceReturnDate is required!"),
  ),
  SalesFlowRef: z
    .string({ message: "SalesFlowRef is required!" })
    .trim()
    .min(1, "SalesFlowRef is required!"),
  OrderBooker: objectId("Order booker").optional(),
  PostStatus: z.union([z.boolean(), z.string().trim()]).optional(),
  Condition: z.preprocess((value) => {
    const text = String(value ?? "").trim().toLowerCase();
    if (text === "damage" || text === "damaged") return "Damage";
    if (text === "fresh") return "Fresh";
    return value;
  }, z.enum(["Fresh", "Damage"], { message: "Condition must be Fresh or Damage" })),
  SalesData: z
    .array(salesReturnLineSchema, { message: "SalesData is required!" })
    .min(1, "SalesData is required!"),
};

/** Accept legacy `Damage` alias; map onto `Condition` before strict parse. */
const withConditionAlias = (schema) =>
  z.preprocess((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    const Condition = raw.Condition ?? raw.Damage;
    const { Damage: _damage, ...rest } = raw;
    return { ...rest, Condition };
  }, schema);

export const createSalesInvoiceReturnSchema = withConditionAlias(
  z.object(salesInvoiceReturnBody).strict(),
);

export const bulkCreateSalesInvoiceReturnSchema = z
  .object({
    salesInvoiceReturns: z
      .array(
        withConditionAlias(z.object(salesInvoiceReturnBody).strict()),
        {
          message: "salesInvoiceReturns is required!",
        },
      )
      .min(1, "salesInvoiceReturns is required!"),
  })
  .strict();

export const updateSalesInvoiceReturnSchema = withConditionAlias(
  z
    .object({
      salesInvoiceReturnId: objectId("Sales invoice return id"),
      ...salesInvoiceReturnBody,
    })
    .strict(),
);

const optStr = z.string().trim().optional();

const voucherLineSchema = z
  .object({
    Account: objectId("Account"),
    Debit: num("Debit"),
    Credit: num("Credit"),
    store: objectId("Store").optional(),
    Client: optStr,
    ClientRef2: optStr,
  })
  .passthrough();

const postSalesInvoiceReturnBody = {
  salesInvoiceReturnId: objectId("Sales invoice return id"),
  // Server rebuilds from Administrative — FE lines ignored / optional.
  VoucharData: z.array(voucherLineSchema).optional(),
  VoucherDate: optStr,
  VoucherType: optStr,
  status: optStr,
  VoucherMainAccount: optStr,
  TotalDebit: optStr,
  TotalCredit: optStr,
  Remarks: optStr,
};

export const postSalesInvoiceReturnSchema = z
  .object(postSalesInvoiceReturnBody)
  .strict();

export const bulkPostSalesInvoiceReturnSchema = z
  .object({
    salesInvoiceReturns: z
      .array(z.object(postSalesInvoiceReturnBody).strict(), {
        message: "salesInvoiceReturns is required!",
      })
      .min(1, "salesInvoiceReturns is required!"),
  })
  .strict();

export const unpostSalesInvoiceReturnSchema = z
  .object({
    salesInvoiceReturnId: objectId("Sales invoice return id"),
  })
  .strict();

export const bulkUnpostSalesInvoiceReturnSchema = z
  .object({
    salesInvoiceReturnIds: z
      .array(objectId("Sales invoice return id"), {
        message: "salesInvoiceReturnIds is required!",
      })
      .min(1, "salesInvoiceReturnIds is required!"),
  })
  .strict();

export const deleteSalesInvoiceReturnSchema = z
  .object({
    salesInvoiceReturnId: objectId("Sales invoice return id"),
  })
  .strict();
