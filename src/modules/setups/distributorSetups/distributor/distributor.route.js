import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateDistributorSchema,
  createDistributorSchema,
  deleteDistributorSchema,
  updateDistributorSchema,
} from "./distributor.validation.js";
import {
  bulkCreateDistributorController,
  createDistributorController,
  deleteDistributorController,
  distributorListController,
  distributorOptionsController,
  updateDistributorController,
} from "./distributor.controller.js";

const distributorRoutes = Router();

distributorRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createDistributorSchema),
  createDistributorController,
);

distributorRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateDistributorSchema),
  bulkCreateDistributorController,
);

distributorRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateDistributorSchema),
  updateDistributorController,
);

distributorRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteDistributorSchema),
  deleteDistributorController,
);

distributorRoutes.get("/list", authMiddleware, distributorListController);
distributorRoutes.get("/options", authMiddleware, distributorOptionsController);

export default distributorRoutes;
