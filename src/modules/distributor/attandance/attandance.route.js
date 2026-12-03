import { Router } from "express";
import multer from "multer";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  createAttandanceController,
  getAllAttandanceController,
  getPendingExtractAttandanceController,
  getTodayAttandanceController,
  sortAttandanceController,
  updateAttandanceController,
} from "./attandance.controller.js";

const attandanceRoutes = Router();

const attendanceImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const type = file.mimetype || "";
    if (!type || type === "application/octet-stream" || type.startsWith("image/")) {
      callback(null, true);
    } else {
      callback(new Error("Only image files can be uploaded"));
    }
  },
}).single("image");

const uploadImage = (req, res, next) => {
  attendanceImage(req, res, (error) => {
    if (!error) return next();
    return res.status(400).json({
      success: false,
      message: error.message || "Image upload failed",
    });
  });
};

attandanceRoutes.post("/", authMiddleware, uploadImage, createAttandanceController);
attandanceRoutes.get("/", authMiddleware, getAllAttandanceController);
attandanceRoutes.get("/today", authMiddleware, getTodayAttandanceController);
attandanceRoutes.get(
  "/SortAttandance",
  authMiddleware,
  sortAttandanceController,
);
attandanceRoutes.get(
  "/getWithoExrtactAttandance",
  authMiddleware,
  getPendingExtractAttandanceController,
);
attandanceRoutes.put(
  "/udpdata/:id",
  authMiddleware,
  updateAttandanceController,
);

export default attandanceRoutes;
