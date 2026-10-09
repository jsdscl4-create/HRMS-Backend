import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const groupShape = {
  // zone ki _id
  Zone: objectId("Zone"),
  GroupName: z
    .string({ message: "Group name is required!" })
    .trim()
    .min(1, "Group name is required!"),
};

export const createGroupSchema = z.object(groupShape).strict();

// bulk: { entries: [{ Zone, GroupName }, ...] }
export const bulkCreateGroupSchema = z
  .object({
    entries: z
      .array(createGroupSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.GroupName)), {
    path: ["entries"],
    message: "Duplicate group names in entries!",
  });

// update me jo field bheji wohi badlegi
export const updateGroupSchema = z
  .object(groupShape)
  .partial()
  .extend({ groupId: objectId("Group ID") })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteGroupSchema = z.object({
  groupId: objectId("Group ID"),
});
