import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createLeaveTypeSchema,
  deleteLeaveTypeSchema,
  updateLeaveTypeSchema,
} from "./leaveType.validation.js";
import {
  createLeaveTypeController,
  deleteLeaveTypeController,
  leaveTypeListController,
  updateLeaveTypeController,
} from "./leaveType.controller.js";

const leaveTypeRoutes = Router();

leaveTypeRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createLeaveTypeSchema),
  createLeaveTypeController,
);

leaveTypeRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateLeaveTypeSchema),
  updateLeaveTypeController,
);

leaveTypeRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteLeaveTypeSchema),
  deleteLeaveTypeController,
);

leaveTypeRoutes.get("/list", authMiddleware, leaveTypeListController);

export default leaveTypeRoutes;
