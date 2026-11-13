import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { dailySalesController } from "./dailySales.controller.js";

const dailySalesRoutes = Router();

dailySalesRoutes.get("/", authMiddleware, dailySalesController);

export default dailySalesRoutes;
