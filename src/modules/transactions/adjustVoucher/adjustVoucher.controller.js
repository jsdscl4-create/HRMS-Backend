import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import { adjustVoucherService } from "./adjustVoucher.service.js";

export const adjustVoucherController = catchAsync(async (req, res) => {
  const data = await adjustVoucherService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.adjustVoucherSuccessfully,
    data,
  });
});
