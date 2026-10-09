import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const channelShape = {
  ChanneName: z
    .string({ message: "Channel name is required!" })
    .trim()
    .min(1, "Channel name is required!"),
  // channel type ki _id
  ChanneType: objectId("Channel type"),
  DiscountType: z.preprocess(
    blank,
    z.string({ message: "Discount type must be text" }).trim().optional(),
  ),
};

export const createChannelSchema = z.object(channelShape).strict();

// bulk: { entries: [{ ChanneName, ChanneType, DiscountType? }, ...] }
export const bulkCreateChannelSchema = z
  .object({
    entries: z
      .array(createChannelSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.ChanneName)), {
    path: ["entries"],
    message: "Duplicate channel names in entries!",
  });

// update me jo field bheji wohi badlegi
export const updateChannelSchema = z
  .object(channelShape)
  .partial()
  .extend({ channelId: objectId("Channel ID") })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteChannelSchema = z.object({
  channelId: objectId("Channel ID"),
});
