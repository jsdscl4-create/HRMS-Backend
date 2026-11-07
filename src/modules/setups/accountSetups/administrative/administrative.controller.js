import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  fetchAdministrativeService,
  updateAdministrativeService,
} from "./administrative.service.js";

export const fetchAdministrativeController = catchAsync(async (_req, res) => {
  const data = await fetchAdministrativeService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.administrativeFetchedSuccessfully,
    data,
  });
});

export const updateAdministrativeController = catchAsync(async (req, res) => {
  const data = await updateAdministrativeService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.administrativeUpdatedSuccessfully,
    data,
  });
});
