import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  orderBookerAchievementExportService,
  orderBookerAchievementService,
} from "./orderBookerAchievement.service.js";

export const orderBookerAchievementQueryController = catchAsync(
  async (req, res) => {
    const data = await orderBookerAchievementService(req.body, req.user);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message:
        labels.orderBookerAchievementFetchedSuccessfully ||
        "Order booker achievement fetched successfully",
      data,
    });
  },
);

export const orderBookerAchievementExportController = catchAsync(
  async (req, res) => {
    try {
      await orderBookerAchievementExportService(req.filters, res, req.user);
    } catch (error) {
      if (res.headersSent) {
        res.destroy(error);
        return;
      }
      throw error;
    }
  },
);
