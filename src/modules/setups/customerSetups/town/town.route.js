import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateTownSchema,
  createTownSchema,
  deleteTownSchema,
  updateTownSchema,
} from "./town.validation.js";
import {
  bulkCreateTownController,
  createTownController,
  deleteTownController,
  townListController,
  updateTownController,
} from "./town.controller.js";

const townRoutes = Router();

townRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createTownSchema),
  createTownController,
);

townRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateTownSchema),
  bulkCreateTownController,
);

townRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateTownSchema),
  updateTownController,
);

townRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteTownSchema),
  deleteTownController,
);

townRoutes.get("/list", authMiddleware, townListController);

export default townRoutes;
