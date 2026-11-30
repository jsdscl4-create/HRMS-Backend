import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createPhysicalVsSystemStockService,
  deletePhysicalVsSystemStockService,
  physicalVsSystemStockDetailService,
  physicalVsSystemStockListService,
  updatePhysicalVsSystemStockService,
} from "./physicalVsSystemStock.service.js";

export const createPhysicalVsSystemStockController = catchAsync(
  async (req, res) => {
    const data = await createPhysicalVsSystemStockService(
      req.body,
      req.files,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.physicalVsSystemStockCreatedSuccessfully,
      data,
    });
  },
);

export const physicalVsSystemStockListController = catchAsync(
  async (_req, res) => {
    const data = await physicalVsSystemStockListService();
    sendResponse(res, HTTP_STATUS.OK, {
      status: true,
      success: true,
      message: labels.physicalVsSystemStockFetchedSuccessfully,
      data,
    });
  },
);

export const physicalVsSystemStockDetailController = catchAsync(
  async (req, res) => {
    const data = await physicalVsSystemStockDetailService(req.params.id);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.physicalVsSystemStockFetchedSuccessfully,
      data,
    });
  },
);

export const updatePhysicalVsSystemStockController = catchAsync(
  async (req, res) => {
    const data = await updatePhysicalVsSystemStockService(
      req.params.id,
      req.body,
      req.files,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.physicalVsSystemStockUpdatedSuccessfully,
      data,
    });
  },
);

export const deletePhysicalVsSystemStockController = catchAsync(
  async (req, res) => {
    const data = await deletePhysicalVsSystemStockService(req.params.id);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.physicalVsSystemStockDeletedSuccessfully,
      data,
    });
  },
);
