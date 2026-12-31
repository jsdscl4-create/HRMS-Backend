import mongoose from "mongoose";
import { REFS } from "./user.model.js"; // path apne folder ke hisaab se

const holidayCalendarSchema = new mongoose.Schema(
  {
    holidayName: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    province: { type: String, trim: true, required: true },
    religionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Religion",
      default: null, // null = sab ke liye holiday
    },
    softDelete: { type: Boolean, default: false },
    optionalHoliday: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

// same dates + same province + same religion dobara add nahi ho sakti
holidayCalendarSchema.index(
  { startDate: 1, endDate: 1, province: 1, religionId: 1 },
  { unique: true },
);

export const HolidayCalendar = mongoose.model(
  "HolidayCalendar",
  holidayCalendarSchema,
);
