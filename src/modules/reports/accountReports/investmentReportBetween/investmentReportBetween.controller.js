import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { investmentReportBetweenService } from "./investmentReportBetween.service.js";

export const investmentReportBetweenController = catchAsync(
  async (req, res) => {
    const data = await investmentReportBetweenService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.investmentReportBetweenFetchedSuccessfully,
      data,
    });
  },
);
