import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import hpp from "hpp";
import authRoutes from "./modules/auth/auth.route.js";
import cors from "cors";
import departmentRoutes from "./modules/department/department.route.js";
import {
  errorHandler,
  notFound,
} from "./middleware/errorHandler.middleware.js";
import designationRoutes from "./modules/designation/designation.route.js";
import religionRoutes from "./modules/religion/religion.route.js";
import holidayCalendarRoutes from "./modules/holidayCalendar/holidayCalendar.route.js";
import allowanceTypeRoutes from "./modules/allowanceType/allowanceType.route.js";
import deductionTypeRoutes from "./modules/deductionType/deductionType.route.js";
import earningDeductionCodeRoutes from "./modules/earningDeductionCode/earningDeductionCode.routes.js";
import companyPolicyRoutes from "./modules/companyPolicy/companyPolicy.route.js";
import leaveTypeRoutes from "./modules/leaveType/leaveType.route.js";
import employeeRoutes from "./modules/employee/Employee.route.js";

const app = express();
app.disable("x-powered-by");
app.use(cors());
app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(hpp());

app.use("/api/auth", authRoutes);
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
