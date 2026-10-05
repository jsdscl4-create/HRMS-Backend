import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { labels } from "../../labels/index.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createReligionService,
  deleteReligionService,
  updateReligionService,
} from "./religion.service.js";

export const createReligionController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addReligion = await createReligionService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.religionCreatedSuccessfully,
    data: addReligion,
  });
});

export const updateReligionController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addReligion = await updateReligionService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.religionUpdatedSuccessfully,
    data: addReligion,
  });
});

export const deleteReligionController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addReligion = await deleteReligionService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.religionDeletedSuccessfully,
    data: addReligion,
  });
});
