import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  bulkCreateCustomerChequeService,
  createCustomerChequeService,
  customerChequeDetailService,
  customerChequeListService,
  updateCustomerChequeStatusService,
} from "./customerCheque.service.js";

export const createCustomerChequeController = catchAsync(async (req, res) => {
  const data = await createCustomerChequeService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.customerChequeCreatedSuccessfully,
    data,
  });
});

export const bulkCreateCustomerChequeController = catchAsync(
  async (req, res) => {
    const data = await bulkCreateCustomerChequeService(
      req.body,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.CREATED, {
      success: true,
      message: labels.customerChequeBulkCreatedSuccessfully,
      data,
    });
  },
);

export const updateCustomerChequeStatusController = catchAsync(
  async (req, res) => {
    const data = await updateCustomerChequeStatusService(
      req.body,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.customerChequeStatusUpdatedSuccessfully,
      data,
    });
  },
);

export const customerChequeListController = catchAsync(async (_req, res) => {
  const data = await customerChequeListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerChequeFetchedSuccessfully,
    data,
  });
});

export const customerChequeDetailController = catchAsync(async (req, res) => {
  const data = await customerChequeDetailService(req.params.customerChequeId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerChequeFetchedSuccessfully,
    data,
  });
});
