import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateVendorService,
  createVendorService,
  deleteVendorService,
  updateVendorService,
  vendorListService,
} from "./vendor.service.js";

export const createVendorController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addVendor = await createVendorService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.vendorCreatedSuccessfully,
    data: addVendor,
  });
});

export const bulkCreateVendorController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addedVendors = await bulkCreateVendorService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.vendorsBulkCreatedSuccessfully,
    data: addedVendors,
  });
});

export const updateVendorController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updatedVendor = await updateVendorService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.vendorUpdatedSuccessfully,
    data: updatedVendor,
  });
});

export const deleteVendorController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedVendor = await deleteVendorService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.vendorDeletedSuccessfully,
    data: deletedVendor,
  });
});

export const vendorListController = catchAsync(async (_req, res) => {
  const vendors = await vendorListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.vendorFetchedSuccessfully,
    data: vendors,
  });
});
