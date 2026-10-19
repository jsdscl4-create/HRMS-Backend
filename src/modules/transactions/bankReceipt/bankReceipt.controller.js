import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  bankReceiptDetailService,
  bankReceiptListService,
  createBankReceiptService,
  updateBankReceiptService,
} from "./bankReceipt.service.js";

export const createBankReceiptController = catchAsync(async (req, res) => {
  const data = await createBankReceiptService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.bankReceiptCreatedSuccessfully,
    data,
  });
});

export const updateBankReceiptController = catchAsync(async (req, res) => {
  const data = await updateBankReceiptService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankReceiptUpdatedSuccessfully,
    data,
  });
});

export const bankReceiptListController = catchAsync(async (_req, res) => {
  const data = await bankReceiptListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankReceiptFetchedSuccessfully,
    data,
  });
});

export const bankReceiptDetailController = catchAsync(async (req, res) => {
  const data = await bankReceiptDetailService(req.params.bankReceiptId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankReceiptFetchedSuccessfully,
    data,
  });
});
