import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { AppError } from "../../errors/AppError.js";
import { labels } from "../../labels/index.js";
import { HolidayCalendarRepository } from "./holidayCalendar.repository.js";

const holidayCalendarRepository = new HolidayCalendarRepository();

export const createHolidayCalendarService = async (data, userId) => {
  const addHolidayCalendar =
    await holidayCalendarRepository.createHolidayCalendarRepository(
      data,
      userId,
    );

  return addHolidayCalendar;
};

export const updateHolidayCalendarService = async (data, userId) => {
  const { holidayCalendarId } = data;

  const record = await holidayCalendarRepository.findById(holidayCalendarId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.holidayCalendarNotFound);
  const updatedHolidayCalendar = await holidayCalendarRepository.updateById({
    ...data,
    _id: holidayCalendarId,
    userId,
  });
  return updatedHolidayCalendar;
};

export const deleteHolidayCalendarService = async (data, userId) => {
  const { holidayCalendarId } = data;

  const record = await holidayCalendarRepository.findById(holidayCalendarId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.holidayCalendarNotFound);
  const deletedHolidayCalendar = await holidayCalendarRepository.deleteById({
    _id: holidayCalendarId,
    userId,
  });
  return deletedHolidayCalendar;
};

export const holidayCalendarListService = async () => {
  const records = await holidayCalendarRepository.findAll();
  return records;
};
