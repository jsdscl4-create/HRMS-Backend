import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createHolidayCalendarService,
  deleteHolidayCalendarService,
  holidayCalendarListService,
  updateHolidayCalendarService,
} from "./holidayCalendar.service.js";

export const createHolidayCalendarController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const addHolidayCalendar = await createHolidayCalendarService(
    req.body,
    userId,
  );
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.holidayCalendarCreatedSuccessfully,
    data: addHolidayCalendar,
  });
});

export const updateHolidayCalendarController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updateHolidayCalendar = await updateHolidayCalendarService(
    req.body,
    userId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.holidayCalendarUpdatedSuccessfully,
    data: updateHolidayCalendar,
  });
});

export const deleteHolidayCalendarController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedHolidayCalendar = await deleteHolidayCalendarService(
    req.body,
    userId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.holidayCalendarDeletedSuccessfully,
    data: deletedHolidayCalendar,
  });
});

export const holidayCalendarListController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const holidayCalendars = await holidayCalendarListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.holidayCalendarFetchedSuccessfully,
    data: holidayCalendars,
  });
});
