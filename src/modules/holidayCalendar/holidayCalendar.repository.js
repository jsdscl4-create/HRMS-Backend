import { HolidayCalendar } from "../../model/holidayCalendar.model.js";

export class HolidayCalendarRepository {
  async createHolidayCalendarRepository(data) {
    return await HolidayCalendar.create({ ...data, createdBy: data?.userId });
  }
}
