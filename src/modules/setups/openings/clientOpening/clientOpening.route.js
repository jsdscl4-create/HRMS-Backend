import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  clientOpeningDetailController,
  clientOpeningListController,
  createClientOpeningController,
  deleteClientOpeningController,
  updateClientOpeningController,
} from "./clientOpening.controller.js";
import {
  createClientOpeningSchema,
  deleteClientOpeningSchema,
  updateClientOpeningSchema,
} from "./clientOpening.validation.js";

const clientOpeningRoutes = Router();

clientOpeningRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createClientOpeningSchema),
  createClientOpeningController,
);

clientOpeningRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateClientOpeningSchema),
  updateClientOpeningController,
);

clientOpeningRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteClientOpeningSchema),
  deleteClientOpeningController,
);

clientOpeningRoutes.get("/list", authMiddleware, clientOpeningListController);

clientOpeningRoutes.get(
  "/:id",
  authMiddleware,
  clientOpeningDetailController,
);

export default clientOpeningRoutes;
