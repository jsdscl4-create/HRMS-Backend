import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createJournalVoucherService,
  journalVoucherDetailService,
  journalVoucherListService,
  postJournalVoucherService,
  unpostJournalVoucherService,
  updateJournalVoucherService,
} from "./journalVoucher.service.js";

export const createJournalVoucherController = catchAsync(async (req, res) => {
  const data = await createJournalVoucherService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.journalVoucherCreatedSuccessfully,
    data,
  });
});

export const updateJournalVoucherController = catchAsync(async (req, res) => {
  const data = await updateJournalVoucherService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.journalVoucherUpdatedSuccessfully,
    data,
  });
});

export const postJournalVoucherController = catchAsync(async (req, res) => {
  const data = await postJournalVoucherService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.journalVoucherPostedSuccessfully,
    data,
  });
});

export const unpostJournalVoucherController = catchAsync(async (req, res) => {
  const data = await unpostJournalVoucherService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.journalVoucherUnpostedSuccessfully,
    data,
  });
});

export const journalVoucherListController = catchAsync(async (_req, res) => {
  const data = await journalVoucherListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.journalVoucherFetchedSuccessfully,
    data,
  });
});

export const journalVoucherDetailController = catchAsync(async (req, res) => {
  const data = await journalVoucherDetailService(req.params.journalVoucherId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.journalVoucherFetchedSuccessfully,
    data,
  });
});
