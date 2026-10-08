import { Router } from "express";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createDesignationSchema,
  deleteDesignationSchema,
  updateDesignationSchema,
} from "./designation.validation.js";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  createDesignationController,
  deleteDesignationController,
  designationListController,
  updateDesignationController,
} from "./designation.controller.js";

const designationRoutes = Router();

designationRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createDesignationSchema),
  createDesignationController,
);

designationRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateDesignationSchema),
  updateDesignationController,
);

designationRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteDesignationSchema),
  deleteDesignationController,
);
designationRoutes.get("/list", authMiddleware, designationListController);

export default designationRoutes;
