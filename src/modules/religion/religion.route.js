import { Router } from "express";
import { validationPipe } from "../../middleware/validation.middleware.js";
import {
  createReligionSchema,
  deleteReligionSchema,
  updateReligionSchema,
} from "./religion.validation.js";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import {
  createReligionController,
  deleteReligionController,
  updateReligionController,
} from "./religion.controller.js";

const ReligionRoutes = Router();

ReligionRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createReligionSchema),
  createReligionController,
);

ReligionRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateReligionSchema),
  updateReligionController,
);

ReligionRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteReligionSchema),
  deleteReligionController,
);

export default ReligionRoutes;
