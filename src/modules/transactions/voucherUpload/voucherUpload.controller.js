import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import { pushVoucherBulkService } from "./voucherUpload.service.js";

export const pushVoucherBulkController = catchAsync(async (req, res) => {
  const data = await pushVoucherBulkService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.voucherUploadPostedSuccessfully,
    data,
  });
});
