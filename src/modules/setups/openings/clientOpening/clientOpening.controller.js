import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  clientOpeningDetailService,
  clientOpeningListService,
  createClientOpeningService,
  deleteClientOpeningService,
  updateClientOpeningService,
} from "./clientOpening.service.js";

export const createClientOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const result = await createClientOpeningService(req.body, userId);
  sendResponse(res, result.created ? HTTP_STATUS.CREATED : HTTP_STATUS.OK, {
    success: true,
    message: result.created
      ? labels.clientOpeningCreatedSuccessfully
      : labels.clientOpeningAppendedSuccessfully,
    data: result.record,
  });
});

export const updateClientOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await updateClientOpeningService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.clientOpeningUpdatedSuccessfully,
    data: record,
  });
});

export const deleteClientOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await deleteClientOpeningService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.clientOpeningDeletedSuccessfully,
    data: record,
  });
});

export const clientOpeningListController = catchAsync(async (req, res) => {
  const records = await clientOpeningListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.clientOpeningFetchedSuccessfully,
    data: records,
  });
});

export const clientOpeningDetailController = catchAsync(async (req, res) => {
  const record = await clientOpeningDetailService(req.params.id);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.clientOpeningFetchedSuccessfully,
    data: record,
  });
});
