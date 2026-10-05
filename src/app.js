import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import hpp from "hpp";
import authRoutes from "./modules/auth/auth.route.js";
import cors from "cors";
import departmentRoutes from "./modules/department/department.route.js";
import { errorHandler, notFound } from "./middleware/errorHandler.middleware.js";

const app = express();
app.disable("x-powered-by");
app.use(cors());
app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(hpp()); // 3. duplicate query params

app.use("/api/auth", authRoutes);
app.use("/api/department", departmentRoutes);



app.use(notFound);
app.use(errorHandler);


export default app;
