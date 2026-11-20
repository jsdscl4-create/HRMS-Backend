import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { enqueueRealizeCreditSmsController } from "./realizeCreditSms.controller.js";

const smsRoutes = Router();

smsRoutes.post(
  "/EnqueueRealizeCreditSms",
  authMiddleware,
  enqueueRealizeCreditSmsController,
);

export default smsRoutes;
