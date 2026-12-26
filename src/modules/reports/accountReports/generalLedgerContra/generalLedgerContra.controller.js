import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { generalLedgerContraReportService } from "./generalLedgerContra.service.js";

export const generalLedgerContraReportController = catchAsync(
  async (req, res) => {
    const data = await generalLedgerContraReportService(
      req.filters || req.body || req.query,
      req.user,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.generalLedgerContraReportFetchedSuccessfully,
      data,
    });
  },
);
