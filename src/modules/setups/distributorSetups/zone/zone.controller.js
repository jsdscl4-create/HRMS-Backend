import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateZoneService,
  createZoneService,
  deleteZoneService,
  updateZoneService,
  zoneListService,
} from "./zone.service.js";

export const createZoneController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createZoneService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.zoneCreatedSuccessfully,
    data,
  });
});

export const bulkCreateZoneController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateZoneService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.zoneBulkCreatedSuccessfully,
    data,
  });
});

export const updateZoneController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateZoneService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.zoneUpdatedSuccessfully,
    data,
  });
});

export const deleteZoneController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteZoneService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.zoneDeletedSuccessfully,
    data,
  });
});

export const zoneListController = catchAsync(async (_req, res) => {
  const data = await zoneListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.zoneFetchedSuccessfully,
    data,
  });
});
