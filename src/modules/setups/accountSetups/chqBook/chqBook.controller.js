import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  addChqBookChequesService,
  chqBookListService,
  createChqBookService,
  deleteChqBookService,
  lastChqBookService,
  openChqBookListService,
  updateChqBookChequeStatusService,
  updateChqBookService,
} from "./chqBook.service.js";

export const createChqBookController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const book = await createChqBookService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.chqBookCreatedSuccessfully,
    data: book,
  });
});

export const updateChqBookController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const book = await updateChqBookService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.chqBookUpdatedSuccessfully,
    data: book,
  });
});

export const deleteChqBookController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const book = await deleteChqBookService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.chqBookDeletedSuccessfully,
    data: book,
  });
});

export const addChqBookChequesController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const book = await addChqBookChequesService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.chqBookChequesAddedSuccessfully,
    data: book,
  });
});

export const updateChqBookChequeStatusController = catchAsync(
  async (req, res) => {
    const userId = req.user?.userId;
    const book = await updateChqBookChequeStatusService(req.body, userId);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.chqBookChequeStatusUpdatedSuccessfully,
      data: book,
    });
  },
);

export const chqBookListController = catchAsync(async (req, res) => {
  const books = await chqBookListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.chqBookFetchedSuccessfully,
    data: books,
  });
});

export const openChqBookListController = catchAsync(async (req, res) => {
  const books = await openChqBookListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.chqBookOpenFetchedSuccessfully,
    data: books,
  });
});

export const lastChqBookController = catchAsync(async (req, res) => {
  const book = await lastChqBookService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.chqBookLastFetchedSuccessfully,
    data: book,
  });
});
