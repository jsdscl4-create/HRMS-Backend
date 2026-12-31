import z from "zod";

const accountId = (requiredMessage) =>
  z
    .string({ message: requiredMessage })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid account id!");

export const createChartOfAccountSchema = z
  .object({
    AccountName: z.string().trim().min(1, "Account name is required!"),
    Stage: z.enum(["1", "2", "3", "4"], {
      message: "Stage must be 1, 2, 3, or 4!",
    }),
    Stage1: accountId("Stage 1 is required!").optional(),
    Stage2: accountId("Stage 2 is required!").optional(),
    Stage3: accountId("Stage 3 is required!").optional(),
    Type: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    const requireParent = (field, message) => {
      if (!data[field]) {
        ctx.addIssue({ code: "custom", path: [field], message });
      }
    };

    if (data.Stage === "2" || data.Stage === "3" || data.Stage === "4") {
      requireParent("Stage1", "Stage 1 is required!");
    }
    if (data.Stage === "3" || data.Stage === "4") {
      requireParent("Stage2", "Stage 2 is required!");
    }
    if (data.Stage === "4") {
      requireParent("Stage3", "Stage 3 is required!");
    }
  });

export const updateChartOfAccountSchema = z.object({
  chartOfAccountId: accountId("Account id is required!"),
  AccountName: z.string().trim().min(1, "Account name is required!"),
});

export const deleteChartOfAccountSchema = z.object({
  chartOfAccountId: accountId("Account id is required!"),
});

export const chartOfAccountBalanceSchema = z.object({
  chartOfAccountId: accountId("Account id is required!"),
});

export const toggleChartOfAccountStatusSchema = z.object({
  chartOfAccountId: accountId("Account id is required!"),
  isActive: z.boolean({ message: "isActive is required!" }),
});
