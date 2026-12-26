import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import { pushVoucherBulkController } from "./voucherUpload.controller.js";
import { pushVoucherBulkSchema } from "./voucherUpload.validation.js";

const voucherUploadRoutes = Router();

voucherUploadRoutes.post(
  "/PushVoucherBulkData",
  authMiddleware,
  validationPipe(pushVoucherBulkSchema),
  pushVoucherBulkController,
);

export default voucherUploadRoutes;
