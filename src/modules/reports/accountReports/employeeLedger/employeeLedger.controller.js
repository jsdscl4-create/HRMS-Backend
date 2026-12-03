import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  employeeLedgerReportService,
  employeeSubLedgerService,
} from "./employeeLedger.service.js";

export const employeeLedgerReportController = catchAsync(async (req, res) => {
  const data = await employeeLedgerReportService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.employeeLedgerReportFetchedSuccessfully,
    data,
  });
});

export const employeeSubLedgerController = catchAsync(async (req, res) => {
  const data = await employeeSubLedgerService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.employeeSubLedgerFetchedSuccessfully,
    data,
  });
});
