import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { advanceDiscountPolicyListService } from "./advanceDiscountPolicy.service.js";

export const advanceDiscountPolicyListController = catchAsync(
  async (_req, res) => {
    const policies = await advanceDiscountPolicyListService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.advanceDiscountPolicyFetchedSuccessfully,
      data: policies,
    });
  },
);
