import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createOrderBookerTargetService,
  deleteOrderBookerTargetService,
  getTargetByMonthService,
  orderBookerTargetDetailService,
  orderBookerTargetListService,
  updateOrderBookerTargetService,
} from "./orderBookerTarget.service.js";

export const createOrderBookerTargetController = catchAsync(
  async (req, res) => {
    const data = await createOrderBookerTargetService(
      req.body,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      status: true,
      message: labels.orderBookerTargetCreatedSuccessfully,
      data,
    });
  },
);

export const orderBookerTargetListController = catchAsync(
  async (_req, res) => {
    const data = await orderBookerTargetListService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      status: true,
      message: labels.orderBookerTargetFetchedSuccessfully,
      data,
    });
  },
);

export const orderBookerTargetDetailController = catchAsync(
  async (req, res) => {
    const data = await orderBookerTargetDetailService(req.params.id);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.orderBookerTargetFetchedSuccessfully,
      data,
    });
  },
);

export const updateOrderBookerTargetController = catchAsync(
  async (req, res) => {
    const data = await updateOrderBookerTargetService(
      req.params.id,
      req.body,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      status: true,
      message: labels.orderBookerTargetUpdatedSuccessfully,
      data,
    });
  },
);

export const deleteOrderBookerTargetController = catchAsync(
  async (req, res) => {
    const data = await deleteOrderBookerTargetService(req.params.id);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.orderBookerTargetDeletedSuccessfully,
      data,
    });
  },
);

export const getTargetByMonthController = catchAsync(async (req, res) => {
  const result = await getTargetByMonthService(req.params.Month);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    status: true,
    message: labels.orderBookerTargetFetchedSuccessfully,
    data: result.data,
    DCData: result.DCData,
    Order: result.Order,
  });
});
