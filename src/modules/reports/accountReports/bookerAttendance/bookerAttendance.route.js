import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  bookerAttendanceExportController,
  bookerAttendanceLookupsController,
  bookerAttendanceQueryController,
} from "./bookerAttendance.controller.js";
import {
  bookerAttendanceExportSchema,
  bookerAttendanceQuerySchema,
} from "./bookerAttendance.validation.js";

const bookerAttendanceRoutes = Router();

bookerAttendanceRoutes.get(
  "/lookups",
  authMiddleware,
  bookerAttendanceLookupsController,
);

bookerAttendanceRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(bookerAttendanceQuerySchema),
  bookerAttendanceQueryController,
);

bookerAttendanceRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(bookerAttendanceExportSchema),
  bookerAttendanceExportController,
);

bookerAttendanceRoutes.post(
  "/export",
  authMiddleware,
  validationPipe(bookerAttendanceExportSchema),
  bookerAttendanceExportController,
);

export default bookerAttendanceRoutes;
