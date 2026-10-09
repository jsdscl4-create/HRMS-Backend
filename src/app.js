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
import chartOfAccountRoutes from "./modules/setups/accountSetups/chartOfAccount/chartOfAccount.route.js";
import chqBookRoutes from "./modules/setups/accountSetups/chqBook/chqBook.route.js";
import openingInventoryRoutes from "./modules/setups/openings/openingInventory/openingInventory.route.js";
import accountOpeningRoutes from "./modules/setups/openings/accountOpening/accountOpening.route.js";
import vendorOpeningRoutes from "./modules/setups/openings/vendorOpening/vendorOpening.route.js";
import clientOpeningRoutes from "./modules/setups/openings/clientOpening/clientOpening.route.js";
import invoiceOpeningRoutes from "./modules/setups/openings/invoiceOpening/invoiceOpening.route.js";
import locationRoutes from "./modules/setups/userSetups/location/location.route.js";
import storeRoutes from "./modules/setups/userSetups/store/store.route.js";
import customerRoutes from "./modules/setups/customerSetups/customer/customer.route.js";
import localityRoutes from "./modules/setups/customerSetups/locality/locality.route.js";
import townRoutes from "./modules/setups/customerSetups/town/town.route.js";
import territoryRoutes from "./modules/setups/customerSetups/territory/territory.route.js";
import channelTypeRoutes from "./modules/setups/customerSetups/channelType/channelType.route.js";
import channelRoutes from "./modules/setups/customerSetups/channel/channel.route.js";
import subChannelRoutes from "./modules/setups/customerSetups/subChannel/subChannel.route.js";
import orderBookerRoutes from "./modules/setups/customerSetups/orderBooker/orderBooker.route.js";
import vendorRoutes from "./modules/setups/productSetup/vendor/vendor.route.js";

const app = express();
app.disable("x-powered-by");
app.use(cors());
app.use(helmet());
// bulk route ki body badi hoti hai, is liye isay global 10kb parser se pehle parse karo
app.use("/api/vendor/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/vendor-opening", express.json({ limit: "1mb" }));
app.use("/api/client-opening", express.json({ limit: "1mb" }));
app.use("/api/invoice-opening", express.json({ limit: "1mb" }));
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(hpp());

app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/location", locationRoutes);
app.use("/api/store", storeRoutes);
app.use("/api/customer", customerRoutes);
app.use("/api/locality", localityRoutes);
app.use("/api/town", townRoutes);
app.use("/api/territory", territoryRoutes);
app.use("/api/channel-type", channelTypeRoutes);
app.use("/api/channel", channelRoutes);
app.use("/api/sub-channel", subChannelRoutes);
app.use("/api/order-booker", orderBookerRoutes);
app.use("/api/vendor", vendorRoutes);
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
app.use("/api/chart-of-account", chartOfAccountRoutes);
app.use("/api/chq-book", chqBookRoutes);
app.use("/api/opening-inventory", openingInventoryRoutes);
app.use("/api/account-opening", accountOpeningRoutes);
app.use("/api/vendor-opening", vendorOpeningRoutes);
app.use("/api/client-opening", clientOpeningRoutes);
app.use("/api/invoice-opening", invoiceOpeningRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
