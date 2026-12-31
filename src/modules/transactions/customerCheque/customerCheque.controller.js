import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  bulkCreateCustomerChequeService,
  createCustomerChequeService,
  customerChequeDetailService,
  customerChequeListService,
  customerChequeOpenInvoicesService,
  customerChequeUnusedService,
  deleteCustomerChequeService,
  updateCustomerChequeDateService,
  updateCustomerChequeService,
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
    const body = {
      ...req.body,
      customerChequeId:
        req.body.customerChequeId ||
        req.params.id ||
        req.params.customerChequeId,
      chq:
        req.body.chq ||
        req.body.chqItems?.[0]?.chq ||
        req.body.chqItems?.[0],
      RealizeDate: req.body.RealizeDate || req.body.Date,
      VoucherDate: req.body.VoucherDate || req.body.Date,
    };
    if (Array.isArray(body.chq)) body.chq = body.chq[0]?.chq || body.chq[0];
    const data = await updateCustomerChequeStatusService(body, req.user?.userId);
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

export const customerChequeUnusedController = catchAsync(async (_req, res) => {
  const data = await customerChequeUnusedService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerChequeFetchedSuccessfully,
    data,
  });
});

export const customerChequeOpenInvoicesController = catchAsync(
  async (req, res) => {
    const data = await customerChequeOpenInvoicesService(
      req.query.customerId || req.query.Customer || req.query.clientId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.customerChequeFetchedSuccessfully,
      data,
    });
  },
);

export const customerChequeDetailController = catchAsync(async (req, res) => {
  const data = await customerChequeDetailService(
    req.params.customerChequeId || req.params.id,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerChequeFetchedSuccessfully,
    data,
  });
});

export const deleteCustomerChequeController = catchAsync(async (req, res) => {
  const data = await deleteCustomerChequeService(
    req.params.customerChequeId || req.params.id || req.body?.customerChequeId,
    req.user?.userId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerChequeDeletedSuccessfully,
    data,
  });
});

export const updateCustomerChequeController = catchAsync(async (req, res) => {
  const data = await updateCustomerChequeService(
    {
      ...req.body,
      customerChequeId:
        req.body.customerChequeId || req.params.id || req.params.customerChequeId,
    },
    req.user?.userId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerChequeUpdatedSuccessfully,
    data,
  });
});

export const updateCustomerChequeDateController = catchAsync(async (req, res) => {
  const data = await updateCustomerChequeDateService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerChequeUpdatedSuccessfully,
    data,
  });
});
