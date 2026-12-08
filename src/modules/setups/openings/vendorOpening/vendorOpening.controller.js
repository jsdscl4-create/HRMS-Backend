import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  createVendorOpeningService,
  deleteVendorOpeningService,
  updateVendorOpeningService,
  vendorOpeningDetailService,
  vendorOpeningListService,
} from "./vendorOpening.service.js";

export const createVendorOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await createVendorOpeningService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.vendorOpeningCreatedSuccessfully,
    data: record,
  });
});

export const updateVendorOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await updateVendorOpeningService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.vendorOpeningUpdatedSuccessfully,
    data: record,
  });
});

export const deleteVendorOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await deleteVendorOpeningService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.vendorOpeningDeletedSuccessfully,
    data: record,
  });
});

export const vendorOpeningListController = catchAsync(async (req, res) => {
  const records = await vendorOpeningListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.vendorOpeningFetchedSuccessfully,
    data: records,
  });
});

export const vendorOpeningDetailController = catchAsync(async (req, res) => {
  const record = await vendorOpeningDetailService(req.params.id);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.vendorOpeningFetchedSuccessfully,
    data: record,
  });
});
