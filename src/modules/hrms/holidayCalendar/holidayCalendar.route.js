import { Router } from "express";
import {
  createHolidayCalendarController,
  deleteHolidayCalendarController,
  holidayCalendarListController,
  updateHolidayCalendarController,
} from "./holidayCalendar.controller.js";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createHolidayCalendarSchema,
  deleteHolidayCalendarSchema,
  updateHolidayCalendarSchema,
} from "./holidayCalendar.validation.js";

const holidayCalendarRoutes = Router();

holidayCalendarRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createHolidayCalendarSchema),
  createHolidayCalendarController,
);
holidayCalendarRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateHolidayCalendarSchema),
  updateHolidayCalendarController,
);

holidayCalendarRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteHolidayCalendarSchema),
  deleteHolidayCalendarController,
);
holidayCalendarRoutes.get(
  "/list",
  authMiddleware,
  holidayCalendarListController,
);

export default holidayCalendarRoutes;
