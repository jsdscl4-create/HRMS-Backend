import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateDistributorOrderBookerService,
  createDistributorOrderBookerService,
  deleteDistributorOrderBookerService,
  distributorOrderBookerListService,
  updateDistributorOrderBookerService,
} from "./distributorOrderBooker.service.js";

export const createDistributorOrderBookerController = catchAsync(
  async (req, res) => {
    const userId = req.user?.userId;
    const data = await createDistributorOrderBookerService(req.body, userId);
    sendResponse(res, HTTP_STATUS.CREATED, {
      success: true,
      message: labels.distributorOrderBookerCreatedSuccessfully,
      data,
    });
  },
);

export const bulkCreateDistributorOrderBookerController = catchAsync(
  async (req, res) => {
    const userId = req.user?.userId;
    const data = await bulkCreateDistributorOrderBookerService(
      req.body,
      userId,
    );
    sendResponse(res, HTTP_STATUS.CREATED, {
      success: true,
      message: labels.distributorOrderBookerBulkCreatedSuccessfully,
      data,
    });
  },
);

export const updateDistributorOrderBookerController = catchAsync(
  async (req, res) => {
    const userId = req.user?.userId;
    const data = await updateDistributorOrderBookerService(req.body, userId);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.distributorOrderBookerUpdatedSuccessfully,
      data,
    });
  },
);

export const deleteDistributorOrderBookerController = catchAsync(
  async (req, res) => {
    const userId = req.user?.userId;
    const data = await deleteDistributorOrderBookerService(req.body, userId);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.distributorOrderBookerDeletedSuccessfully,
      data,
    });
  },
);

export const distributorOrderBookerListController = catchAsync(
  async (_req, res) => {
    const data = await distributorOrderBookerListService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.distributorOrderBookerFetchedSuccessfully,
      data,
    });
  },
);
