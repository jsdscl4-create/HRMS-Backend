import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  fetchCompanyPolicyService,
  updateCompanyPolicyService,
} from "./companyPolicy.service.js";

export const fetchCompanyPolicyController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const companyPolicy = await fetchCompanyPolicyService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.companyPolicyFetchSuccessfully,
    data: companyPolicy,
  });
});

export const updateCompanyPolicyController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const companyPolicy = await updateCompanyPolicyService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.companyPolicyFetchSuccessfully,
    data: companyPolicy,
  });
});
