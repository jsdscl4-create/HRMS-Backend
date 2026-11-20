import { z } from "zod";

const objectIdLike = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const idText = (value) => {
  if (value == null || value === "") return "";
  if (typeof value === "object") {
    return String(value.value ?? value._id ?? "").trim();
  }
  return String(value).trim();
};

const storeIdsInput = z.preprocess((value) => {
  let list = [];
  if (Array.isArray(value)) list = value.map(idText);
  else if (value != null && value !== "") {
    list = String(value)
      .split(",")
      .map((item) => item.trim());
  }
  return [
    ...new Set(list.filter((id) => objectIdLike.safeParse(id).success)),
  ];
}, z.array(objectIdLike).default([]));

export const inventoryValuationSchema = z
  .object({
    startDate: z
      .string({ required_error: "startDate is required" })
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD"),
    endDate: z
      .string({ required_error: "endDate is required" })
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD"),
    productId: z.union([
      objectIdLike,
      z.string().trim().min(1),
    ]),
    product: z.union([objectIdLike, z.literal(""), z.null()]).optional(),
    locationId: z.union([objectIdLike, z.literal(""), z.null()]).optional(),
    Location: z.union([objectIdLike, z.literal(""), z.null()]).optional(),
    storeIds: storeIdsInput.optional(),
    stores: storeIdsInput.optional(),
    Store: z.union([z.string(), z.array(z.any()), z.null()]).optional(),
    userStoreIds: storeIdsInput.optional(),
    status: z.enum(["Post", "UnPost", "Both"]).optional().default("Post"),
    damage: z.enum(["Fresh", "Damage", "Both"]).optional().default("Fresh"),
    productLabel: z.string().optional(),
    locationLabel: z.string().optional(),
    storeLabel: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startDate > data.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "endDate must be >= startDate",
      });
    }
  })
  .transform((data) => {
    const productId = idText(data.productId || data.product);
    const storeIds =
      data.storeIds?.length
        ? data.storeIds
        : data.stores?.length
          ? data.stores
          : String(data.Store || "")
              .split(",")
              .map((s) => s.trim())
              .filter((id) => objectIdLike.safeParse(id).success);
    const userStoreIds = data.userStoreIds?.length
      ? data.userStoreIds
      : storeIds;
    return {
      startDate: data.startDate,
      endDate: data.endDate,
      productId,
      locationId: idText(data.locationId || data.Location),
      storeIds: [...new Set(storeIds)],
      userStoreIds: [...new Set(userStoreIds)],
      status: data.status || "Post",
      damage: data.damage || "Fresh",
      productLabel: String(data.productLabel || "").trim(),
      locationLabel: String(data.locationLabel || "").trim(),
      storeLabel: String(data.storeLabel || "").trim(),
    };
  });
