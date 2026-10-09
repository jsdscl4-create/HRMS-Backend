import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateTransporterSchema,
  createTransporterSchema,
  deleteTransporterSchema,
  updateTransporterSchema,
} from "./transporter.validation.js";
import {
  bulkCreateTransporterController,
  createTransporterController,
  deleteTransporterController,
  transporterListController,
  updateTransporterController,
} from "./transporter.controller.js";

const transporterRoutes = Router();

transporterRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createTransporterSchema),
  createTransporterController,
);

transporterRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateTransporterSchema),
  bulkCreateTransporterController,
);

transporterRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateTransporterSchema),
  updateTransporterController,
);

transporterRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteTransporterSchema),
  deleteTransporterController,
);

transporterRoutes.get("/list", authMiddleware, transporterListController);

export default transporterRoutes;
