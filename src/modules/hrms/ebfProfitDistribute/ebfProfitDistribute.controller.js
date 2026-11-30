import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createEbfProfitJvService,
  divideEbfProfitDistributeService,
  previewEbfProfitDistributeService,
} from "./ebfProfitDistribute.service.js";

export const previewEbfProfitDistributeController = catchAsync(
  async (req, res) => {
    const data = await previewEbfProfitDistributeService(
      req.filters || req.query,
    );
    return sendResponse(res, HTTP_STATUS.OK, {
      message: labels.ebfProfitPreviewFetchedSuccessfully,
      data,
    });
  },
);

export const divideEbfProfitDistributeController = catchAsync(
  async (req, res) => {
    const data = await divideEbfProfitDistributeService({
      ...req.body,
      userId: req.user?._id || req.user?.id,
    });
    return sendResponse(res, HTTP_STATUS.OK, {
      message: labels.ebfProfitDividedSuccessfully,
      data,
    });
  },
);

export const createEbfProfitJvController = catchAsync(async (req, res) => {
  const data = await createEbfProfitJvService({
    ...req.body,
    userId: req.user?._id || req.user?.id,
  });
  return sendResponse(res, HTTP_STATUS.OK, {
    message: labels.ebfProfitJvCreatedSuccessfully,
    data,
  });
});
