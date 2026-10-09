import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const name = z
  .string({ message: "Channel type name is required!" })
  .trim()
  .min(1, "Channel type name is required!");

export const createChannelTypeSchema = z
  .object({ ChanneTypeName: name })
  .strict();

// bulk: { entries: [{ ChanneTypeName }, ...] }
export const bulkCreateChannelTypeSchema = z
  .object({
    entries: z
      .array(createChannelTypeSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.ChanneTypeName)), {
    path: ["entries"],
    message: "Duplicate channel type names in entries!",
  });

export const updateChannelTypeSchema = z
  .object({ channelTypeId: objectId("Channel type ID"), ChanneTypeName: name })
  .strict();

export const deleteChannelTypeSchema = z.object({
  channelTypeId: objectId("Channel type ID"),
});
