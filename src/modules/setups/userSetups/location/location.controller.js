import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  createLocationService,
  deleteLocationService,
  locationListService,
  updateLocationService,
} from "./location.service.js";

export const createLocationController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addLocation = await createLocationService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.locationCreatedSuccessfully,
    data: addLocation,
  });
});

export const updateLocationController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updatedLocation = await updateLocationService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.locationUpdatedSuccessfully,
    data: updatedLocation,
  });
});

export const deleteLocationController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedLocation = await deleteLocationService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.locationDeletedSuccessfully,
    data: deletedLocation,
  });
});

export const locationListController = catchAsync(async (_req, res) => {
  const locations = await locationListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.locationFetchedSuccessfully,
    data: locations,
  });
});
