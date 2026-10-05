import mongoose from "mongoose";

const holidayCalendarSchema = new mongoose.Schema(
  {
    holidayName: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    province: { type: String, trim: true, required: true },
    religionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Religion",
      default: null,
      required: true,
    },
    optionalHoliday: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
holidayCalendarSchema.index({ startDate: 1, endDate: 1 });

export const HolidayCalendar = mongoose.model(
  "HolidayCalendar",
  holidayCalendarSchema,
);
