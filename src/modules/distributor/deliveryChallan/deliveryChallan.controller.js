import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  cancelDeliveryChallanService,
  createDeliveryChallanService,
  deleteDeliveryChallanService,
  deliveryChallanDeliveredByDistributorService,
  deliveryChallanDetailService,
  deliveryChallanListService,
  openOrdersForDeliveryService,
  stockForDeliveryService,
  updateDeliveryChallanBiltyService,
  sendDeliveryChallanToSndService,
} from "./deliveryChallan.service.js";

export const createDeliveryChallanController = catchAsync(async (req, res) => {
  const data = await createDeliveryChallanService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.deliveryChallanCreatedSuccessfully,
    data,
  });
});

export const deliveryChallanListController = catchAsync(async (req, res) => {
  const result = await deliveryChallanListService(req.query || {});
  if (Array.isArray(result)) {
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.deliveryChallanFetchedSuccessfully,
      data: result,
    });
    return;
  }
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deliveryChallanFetchedSuccessfully,
    data: result.data,
    total: result.total,
    page: result.page,
    limit: result.limit,
  });
});

export const deliveryChallanDetailController = catchAsync(async (req, res) => {
  const data = await deliveryChallanDetailService(
    req.params.deliveryChallanId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deliveryChallanFetchedSuccessfully,
    data,
  });
});

export const stockForDeliveryController = catchAsync(async (req, res) => {
  const data = await stockForDeliveryService(
    req.query?.Store,
    req.query?.Location,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deliveryChallanStockFetchedSuccessfully,
    data,
  });
});

export const openOrdersForDeliveryController = catchAsync(async (req, res) => {
  const data = await openOrdersForDeliveryService(req.params.distributorId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deliveryChallanOpenOrdersFetchedSuccessfully,
    data,
  });
});

export const deliveryChallanDeliveredByDistributorController = catchAsync(
  async (req, res) => {
    const data = await deliveryChallanDeliveredByDistributorService(
      req.params.distributorId,
      req.user,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.deliveryChallanFetchedSuccessfully,
      data,
    });
  },
);

export const updateDeliveryChallanBiltyController = catchAsync(
  async (req, res) => {
    const data = await updateDeliveryChallanBiltyService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.deliveryChallanBiltyUpdatedSuccessfully,
      data,
    });
  },
);

export const deleteDeliveryChallanController = catchAsync(async (req, res) => {
  const data = await deleteDeliveryChallanService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deliveryChallanDeletedSuccessfully,
    data,
  });
});

export const sendDeliveryChallanToSndController = catchAsync(async (req, res) => {
  const data = await sendDeliveryChallanToSndService(
    req.params.deliveryChallanId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deliveryChallanSentToSndSuccessfully,
    data,
  });
});

export const cancelDeliveryChallanController = catchAsync(async (req, res) => {
  const data = await cancelDeliveryChallanService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deliveryChallanCancelledSuccessfully,
    data,
  });
});
