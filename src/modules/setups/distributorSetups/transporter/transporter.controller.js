import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateTransporterService,
  createTransporterService,
  deleteTransporterService,
  transporterListService,
  updateTransporterService,
} from "./transporter.service.js";

export const createTransporterController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createTransporterService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.transporterCreatedSuccessfully,
    data,
  });
});

export const bulkCreateTransporterController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateTransporterService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.transporterBulkCreatedSuccessfully,
    data,
  });
});

export const updateTransporterController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateTransporterService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transporterUpdatedSuccessfully,
    data,
  });
});

export const deleteTransporterController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteTransporterService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transporterDeletedSuccessfully,
    data,
  });
});

export const transporterListController = catchAsync(async (_req, res) => {
  const data = await transporterListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transporterFetchedSuccessfully,
    data,
  });
});
