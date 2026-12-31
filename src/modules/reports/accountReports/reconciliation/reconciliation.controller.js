import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  reconciliationMetaService,
  reconciliationReportService,
} from "./reconciliation.service.js";

export const reconciliationReportController = catchAsync(async (req, res) => {
  const data = await reconciliationReportService(req.filters || req.query);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.reconciliationFetchedSuccessfully,
    data,
  });
});

export const reconciliationMetaController = catchAsync(async (_req, res) => {
  const data = await reconciliationMetaService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.reconciliationMetaFetchedSuccessfully,
    data,
  });
});
