import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateVendorSchema,
  createVendorSchema,
  deleteVendorSchema,
  updateVendorSchema,
} from "./vendor.validation.js";
import {
  bulkCreateVendorController,
  createVendorController,
  deleteVendorController,
  updateVendorController,
  vendorListController,
} from "./vendor.controller.js";

const vendorRoutes = Router();

vendorRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createVendorSchema),
  createVendorController,
);

vendorRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateVendorSchema),
  bulkCreateVendorController,
);

vendorRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateVendorSchema),
  updateVendorController,
);

vendorRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteVendorSchema),
  deleteVendorController,
);

vendorRoutes.get("/list", authMiddleware, vendorListController);

export default vendorRoutes;
