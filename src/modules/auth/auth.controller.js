import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { labels } from "../../labels/index.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  accessService,
  changePasswordService,
  loginService,
} from "./auth.service.js";

export const loginController = catchAsync(async (req, res) => {
  const result = await loginService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.userLoggedInSuccessfully,
    data: result,
  });
});

export const accessController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const access = await accessService(userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.userFetchedSuccessfully,
    data: access,
  });
});

export const changePasswordController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await changePasswordService(userId, req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.passwordChangedSuccessfully,
    data,
  });
});
