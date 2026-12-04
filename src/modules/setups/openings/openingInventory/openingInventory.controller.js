import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  createOpeningInventoryService,
  deleteOpeningInventoryService,
  deleteOpeningInventoryYearService,
  openingInventoryDetailService,
  openingInventoryListService,
  openingInventoryYearsService,
  updateOpeningInventoryService,
  updateOpeningInventoryStatusService,
} from "./openingInventory.service.js";

export const createOpeningInventoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const result = await createOpeningInventoryService(req.body, userId);
  sendResponse(res, result.created ? HTTP_STATUS.CREATED : HTTP_STATUS.OK, {
    success: true,
    message: result.created
      ? labels.openingInventoryCreatedSuccessfully
      : labels.openingInventoryAppendedSuccessfully,
    data: result.record,
  });
});

export const updateOpeningInventoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await updateOpeningInventoryService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.openingInventoryUpdatedSuccessfully,
    data: record,
  });
});

export const deleteOpeningInventoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await deleteOpeningInventoryService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.openingInventoryDeletedSuccessfully,
    data: record,
  });
});

export const deleteOpeningInventoryYearController = catchAsync(
  async (req, res) => {
    const userId = req.user?.userId;
    const record = await deleteOpeningInventoryYearService(req.body, userId);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.openingInventoryYearDeletedSuccessfully,
      data: record,
    });
  },
);

export const updateOpeningInventoryStatusController = catchAsync(
  async (req, res) => {
    const userId = req.user?.userId;
    const record = await updateOpeningInventoryStatusService(req.body, userId);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.openingInventoryStatusUpdatedSuccessfully,
      data: record,
    });
  },
);

export const openingInventoryListController = catchAsync(async (req, res) => {
  const records = await openingInventoryListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.openingInventoryFetchedSuccessfully,
    data: records,
  });
});

export const openingInventoryDetailController = catchAsync(async (req, res) => {
  const record = await openingInventoryDetailService(
    req.params.openingInventoryId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.openingInventoryFetchedSuccessfully,
    data: record,
  });
});

export const openingInventoryYearsController = catchAsync(async (req, res) => {
  const years = await openingInventoryYearsService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.openingInventoryYearsFetchedSuccessfully,
    data: years,
  });
});
