import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateCustomerService,
  createCustomerService,
  customerListService,
  customerOptionsService,
  deleteCustomerService,
  updateCustomerService,
} from "./customer.service.js";

export const createCustomerController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addCustomer = await createCustomerService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.customerCreatedSuccessfully,
    data: addCustomer,
  });
});

export const bulkCreateCustomerController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const customers = await bulkCreateCustomerService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.customersBulkCreatedSuccessfully,
    data: customers,
  });
});

export const updateCustomerController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updatedCustomer = await updateCustomerService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerUpdatedSuccessfully,
    data: updatedCustomer,
  });
});

export const deleteCustomerController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedCustomer = await deleteCustomerService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerDeletedSuccessfully,
    data: deletedCustomer,
  });
});

export const customerListController = catchAsync(async (_req, res) => {
  const customers = await customerListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerFetchedSuccessfully,
    data: customers,
  });
});

export const customerOptionsController = catchAsync(async (req, res) => {
  const customers = await customerOptionsService({
    search: req.query.search ?? req.query.q,
    limit: req.query.limit,
  });
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.customerFetchedSuccessfully,
    data: customers,
  });
});
