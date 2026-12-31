import z from "zod";
import { startOfDay } from "../../../utils/date.js";

export const createHolidayCalendarSchema = z
  .object({
    holidayName: z.string().min(1, "Holiday name is required!"),
    startDate: z.coerce.date({ message: "Valid start date is required" }),
    endDate: z.coerce.date({ message: "Valid end date is required" }),
    province: z.string().min(1, "Province is required"),
    religionId: z.string().min(1, "Religion is required"),
    optionalHoliday: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    const today = startOfDay(new Date());
    const start = startOfDay(data.startDate);
    const end = startOfDay(data.endDate);
    if (start <= today) {
      ctx.addIssue({
        code: "custom",
        path: ["startDate"],
        message:
          "Start date must be a future date (today or past is not allowed)",
      });
    }
    if (start > end) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date cannot be before start date",
      });
    }
  });

export const updateHolidayCalendarSchema = z
  .object({
    holidayName: z.string().min(1, "Holiday name is required!"),
    startDate: z.coerce.date({ message: "Valid start date is required" }),
    endDate: z.coerce.date({ message: "Valid end date is required" }),
    province: z.string().min(1, "Province is required"),
    religionId: z.string().min(1, "Religion is required"),
    optionalHoliday: z.boolean().optional(),
    holidayCalendarId: z.string().min(1, "Holiday calendar ID is required!"),
  })
  .superRefine((data, ctx) => {
    const today = startOfDay(new Date());
    const start = startOfDay(data.startDate);
    const end = startOfDay(data.endDate);
    if (start <= today) {
      ctx.addIssue({
        code: "custom",
        path: ["startDate"],
        message:
          "Start date must be a future date (today or past is not allowed)",
      });
    }
    if (start > end) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date cannot be before start date",
      });
    }
  });

export const deleteHolidayCalendarSchema = z.object({
  holidayCalendarId: z.string().min(1, "Holiday calendar ID is required!"),
});
