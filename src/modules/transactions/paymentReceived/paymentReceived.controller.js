import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createPaymentReceivedService,
  paymentReceivedDetailService,
  paymentReceivedListService,
  postPaymentReceivedVoucherService,
} from "./paymentReceived.service.js";

export const createPaymentReceivedController = catchAsync(async (req, res) => {
  const data = await createPaymentReceivedService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.paymentReceivedCreatedSuccessfully,
    data,
  });
});

export const postPaymentReceivedVoucherController = catchAsync(
  async (req, res) => {
    const data = await postPaymentReceivedVoucherService(
      req.body,
      req.user?.userId,
    );
    const message =
      data?.status === "Rejected"
        ? labels.paymentReceivedRejectedSuccessfully
        : labels.paymentReceivedAcceptedSuccessfully;
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message,
      data,
    });
  },
);

export const paymentReceivedListController = catchAsync(async (_req, res) => {
  const data = await paymentReceivedListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.paymentReceivedFetchedSuccessfully,
    data,
  });
});

export const paymentReceivedDetailController = catchAsync(async (req, res) => {
  const data = await paymentReceivedDetailService(
    req.params.paymentReceivedId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.paymentReceivedFetchedSuccessfully,
    data,
  });
});
