import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  deleteUserService,
  getUserByIdService,
  getUserProfileService,
  getUsersService,
  updateUserService,
  userRegisterService,
} from "./user.service.js";

export const userRegisterController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addUser = await userRegisterService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.userRegisteredSuccessfully,
    data: addUser,
  });
});

export const updateUserController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updatedUser = await updateUserService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.userUpdatedSuccessfully,
    data: updatedUser,
  });
});

export const deleteUserController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedUser = await deleteUserService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.userDeletedSuccessfully,
    data: deletedUser,
  });
});

export const getUsersController = catchAsync(async (_req, res) => {
  const users = await getUsersService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.userFetchedSuccessfully,
    data: users,
  });
});

export const getUserProfileController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const profile = await getUserProfileService(userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.userProfileFetchedSuccessfully,
    data: profile,
  });
});

export const getUserByIdController = catchAsync(async (req, res) => {
  const user = await getUserByIdService(req.params.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.userFetchedSuccessfully,
    data: user,
  });
});
