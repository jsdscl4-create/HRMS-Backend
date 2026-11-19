import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  sundryDebtorBalanceExportService,
  sundryDebtorBalanceService,
} from "./sundryDebtorBalance.service.js";

export const sundryDebtorBalanceQueryController = catchAsync(
  async (req, res) => {
    const data = await sundryDebtorBalanceService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message:
        labels.sundryDebtorBalanceFetchedSuccessfully ||
        "Sundry debtor balance fetched successfully",
      data,
    });
  },
);

export const sundryDebtorBalanceExportController = catchAsync(
  async (req, res) => {
    try {
      await sundryDebtorBalanceExportService(req.filters, res);
    } catch (error) {
      if (res.headersSent) {
        res.destroy(error);
        return;
      }
      throw error;
    }
  },
);
