import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  financialYearActiveService,
  financialYearListService,
  financialYearSetActiveService,
  financialYearValidateService,
} from "./financialYear.service.js";

export const financialYearActiveController = catchAsync(async (_req, res) => {
  const data = await financialYearActiveService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: data
      ? labels.financialYearActiveFetchedSuccessfully
      : labels.financialYearNoActive,
    data,
  });
});

export const financialYearListController = catchAsync(async (_req, res) => {
  const data = await financialYearListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.financialYearListFetchedSuccessfully,
    data,
  });
});

export const financialYearSetActiveController = catchAsync(async (req, res) => {
  const id = req.params?.id;
  const data = await financialYearSetActiveService(
    id,
    req.user?.userId || req.user?._id,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: `${labels.financialYear} ${data.startDate} to ${data.endDate} is now active`,
    data,
  });
});

export const financialYearValidateController = catchAsync(async (req, res) => {
  const result = await financialYearValidateService(req.body?.date);
  sendResponse(
    res,
    result.valid ? HTTP_STATUS.OK : HTTP_STATUS.FORBIDDEN,
    {
      success: result.valid,
      message: result.message || labels.financialYearValidateOk,
      data: {
        valid: result.valid,
        activeYear: result.activeYear || null,
      },
      activeYear: result.activeYear || null,
    },
  );
});
