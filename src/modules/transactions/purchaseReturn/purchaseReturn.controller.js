import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import { createPurchaseReturnService } from "./purchaseReturn.service.js";

export const createPurchaseReturnController = catchAsync(async (req, res) => {
  const data = await createPurchaseReturnService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.purchaseReturnCreatedSuccessfully,
    data,
  });
});
