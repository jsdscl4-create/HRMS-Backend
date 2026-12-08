import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  createVendorOpeningController,
  deleteVendorOpeningController,
  updateVendorOpeningController,
  vendorOpeningDetailController,
  vendorOpeningListController,
} from "./vendorOpening.controller.js";
import {
  createVendorOpeningSchema,
  deleteVendorOpeningSchema,
  updateVendorOpeningSchema,
} from "./vendorOpening.validation.js";

const vendorOpeningRoutes = Router();

vendorOpeningRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createVendorOpeningSchema),
  createVendorOpeningController,
);

vendorOpeningRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateVendorOpeningSchema),
  updateVendorOpeningController,
);

vendorOpeningRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteVendorOpeningSchema),
  deleteVendorOpeningController,
);

vendorOpeningRoutes.get("/list", authMiddleware, vendorOpeningListController);

vendorOpeningRoutes.get(
  "/:id",
  authMiddleware,
  vendorOpeningDetailController,
);

export default vendorOpeningRoutes;
