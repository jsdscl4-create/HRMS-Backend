import { Router } from "express";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createReligionSchema,
  deleteReligionSchema,
  updateReligionSchema,
} from "./religion.validation.js";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  createReligionController,
  deleteReligionController,
  religionListController,
  updateReligionController,
} from "./religion.controller.js";

const religionRoutes = Router();

religionRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createReligionSchema),
  createReligionController,
);

religionRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateReligionSchema),
  updateReligionController,
);

religionRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteReligionSchema),
  deleteReligionController,
);

religionRoutes.get("/list", authMiddleware, religionListController);

export default religionRoutes;
