import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { labels } from "../../labels/index.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { loginService } from "./auth.service.js";

export const loginController = catchAsync(async (req, res) => {
  const result = await loginService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.userLoggedInSuccessfully,
    data: result,
  });
});
