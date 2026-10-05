import { HolidayCalendarRepository } from "./holidayCalendar.repository";

const holidayCalendarRepository = new HolidayCalendarRepository();

export const createHolidayCalendarService = async (data, userId) => {
  const addHolidayCalendar =
    await holidayCalendarRepository.createHolidayCalendarRepository(
      data,
      userId,
    );

  return addHolidayCalendar;
};
