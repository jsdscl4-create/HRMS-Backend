import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateDistributorZsmSchema,
  createDistributorZsmSchema,
  deleteDistributorZsmSchema,
  updateDistributorZsmSchema,
} from "./distributorZsm.validation.js";
import {
  bulkCreateDistributorZsmController,
  createDistributorZsmController,
  deleteDistributorZsmController,
  distributorZsmListController,
  updateDistributorZsmController,
} from "./distributorZsm.controller.js";

const distributorZsmRoutes = Router();

distributorZsmRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createDistributorZsmSchema),
  createDistributorZsmController,
);

distributorZsmRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateDistributorZsmSchema),
  bulkCreateDistributorZsmController,
);

distributorZsmRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateDistributorZsmSchema),
  updateDistributorZsmController,
);

distributorZsmRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteDistributorZsmSchema),
  deleteDistributorZsmController,
);

distributorZsmRoutes.get("/list", authMiddleware, distributorZsmListController);

export default distributorZsmRoutes;
