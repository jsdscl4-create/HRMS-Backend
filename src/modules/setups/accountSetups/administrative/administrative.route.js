import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  fetchAdministrativeController,
  updateAdministrativeController,
} from "./administrative.controller.js";
import { updateAdministrativeSchema } from "./administrative.validation.js";

const administrativeRoutes = Router();

administrativeRoutes.get("/fetch", authMiddleware, fetchAdministrativeController);

administrativeRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateAdministrativeSchema),
  updateAdministrativeController,
);

export default administrativeRoutes;
