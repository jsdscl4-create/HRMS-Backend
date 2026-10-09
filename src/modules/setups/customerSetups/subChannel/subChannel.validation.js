import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const name = z
  .string({ message: "Sub channel name is required!" })
  .trim()
  .min(1, "Sub channel name is required!");

export const createSubChannelSchema = z
  .object({ SubChanneName: name })
  .strict();

// bulk: { entries: [{ SubChanneName }, ...] }
export const bulkCreateSubChannelSchema = z
  .object({
    entries: z
      .array(createSubChannelSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.SubChanneName)), {
    path: ["entries"],
    message: "Duplicate sub channel names in entries!",
  });

export const updateSubChannelSchema = z
  .object({ subChannelId: objectId("Sub channel ID"), SubChanneName: name })
  .strict();

export const deleteSubChannelSchema = z.object({
  subChannelId: objectId("Sub channel ID"),
});
