import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { userRegisterService } from "./user.service.js";

export const userRegisterController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const addUser = await userRegisterService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.userRegisteredSuccessfully,
    data: addUser,
  });
});
