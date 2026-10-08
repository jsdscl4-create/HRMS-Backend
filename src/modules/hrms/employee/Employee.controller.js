import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import { createEmployeeService } from "./Employee.service.js";

export const createEmployeeController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const addEmployee = await createEmployeeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.employeeCreatedSuccessfully,
    data: addEmployee,
  });
});
