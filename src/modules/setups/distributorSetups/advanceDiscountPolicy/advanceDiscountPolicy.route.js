import { Router } from "express";
import { advanceDiscountPolicyListController } from "./advanceDiscountPolicy.controller.js";

const advanceDiscountPolicyRoutes = Router();

// Public list: seeds defaults and returns active policies sorted by value
advanceDiscountPolicyRoutes.get("/", advanceDiscountPolicyListController);
advanceDiscountPolicyRoutes.get("/list", advanceDiscountPolicyListController);

export default advanceDiscountPolicyRoutes;
