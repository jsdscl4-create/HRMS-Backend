import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { labels } from "../../labels/index.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { createHolidayCalendarService } from "./holidayCalendar.service.js";

export const createHolidayCalendarController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const addHolidayCalendar = await createHolidayCalendarService(
    req.body,
    userId,
  );
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.designationDeletedSuccessfully,
    data: addHolidayCalendar,
  });
});
