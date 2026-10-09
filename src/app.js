import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import hpp from "hpp";
import authRoutes from "./modules/auth/auth.route.js";
import cors from "cors";
import departmentRoutes from "./modules/hrms/department/department.route.js";
import {
  errorHandler,
  notFound,
} from "./middleware/errorHandler.middleware.js";
import designationRoutes from "./modules/hrms/designation/designation.route.js";
import religionRoutes from "./modules/hrms/religion/religion.route.js";
import holidayCalendarRoutes from "./modules/hrms/holidayCalendar/holidayCalendar.route.js";
import allowanceTypeRoutes from "./modules/hrms/allowanceType/allowanceType.route.js";
import deductionTypeRoutes from "./modules/hrms/deductionType/deductionType.route.js";
import earningDeductionCodeRoutes from "./modules/hrms/earningDeductionCode/earningDeductionCode.routes.js";
import companyPolicyRoutes from "./modules/hrms/companyPolicy/companyPolicy.route.js";
import leaveTypeRoutes from "./modules/hrms/leaveType/leaveType.route.js";
import employeeRoutes from "./modules/hrms/employee/Employee.route.js";
import userRoutes from "./modules/setups/userSetups/user/user.route.js";
import locationRoutes from "./modules/setups/userSetups/location/location.route.js";
import storeRoutes from "./modules/setups/userSetups/store/store.route.js";
import vendorRoutes from "./modules/setups/productSetup/vendor/vendor.route.js";
import categoryRoutes from "./modules/setups/productSetup/category/category.route.js";
import brandRoutes from "./modules/setups/productSetup/brand/brand.route.js";
import masterSkuRoutes from "./modules/setups/productSetup/masterSku/masterSku.route.js";
import skuRoutes from "./modules/setups/productSetup/sku/sku.route.js";

const app = express();
app.disable("x-powered-by");
app.use(cors());
app.use(helmet());
// bulk route ki body badi hoti hai, is liye isay global 10kb parser se pehle parse karo
app.use("/api/vendor/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/category/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/brand/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/master-sku/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/sku/bulk-create", express.json({ limit: "1mb" }));
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(hpp());

app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/location", locationRoutes);
app.use("/api/store", storeRoutes);
app.use("/api/vendor", vendorRoutes);
app.use("/api/category", categoryRoutes);
app.use("/api/brand", brandRoutes);
app.use("/api/master-sku", masterSkuRoutes);
app.use("/api/sku", skuRoutes);
app.use("/api/department", departmentRoutes);
app.use("/api/designation", designationRoutes);
app.use("/api/religion", religionRoutes);
app.use("/api/holiday-calendar", holidayCalendarRoutes);
app.use("/api/allowance-type", allowanceTypeRoutes);
app.use("/api/deduction-type", deductionTypeRoutes);
app.use("/api/earning-code", earningDeductionCodeRoutes);
app.use("/api/company-policy-routes", companyPolicyRoutes);
app.use("/api/leave-type", leaveTypeRoutes);
app.use("/api/employee", employeeRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
