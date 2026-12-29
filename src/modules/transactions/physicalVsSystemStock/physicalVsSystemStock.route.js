import { Router } from "express";
import multer from "multer";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  createPhysicalVsSystemStockController,
  deletePhysicalVsSystemStockController,
  physicalVsSystemStockDetailController,
  physicalVsSystemStockListController,
  updatePhysicalVsSystemStockController,
} from "./physicalVsSystemStock.controller.js";

const physicalVsSystemStockRoutes = Router();

const stockImages = multer({
  storage: multer.memoryStorage(),
  limits: {
    fieldSize: 50 * 1024 * 1024,
    fileSize: 10 * 1024 * 1024,
    files: 5,
  },
  fileFilter: (_req, file, callback) => {
    const type = file.mimetype || "";
    if (!type || type === "application/octet-stream" || type.startsWith("image/")) {
      callback(null, true);
    } else {
      callback(new Error("Only image files can be uploaded"));
    }
  },
}).array("Images", 5);

const uploadImages = (req, res, next) => {
  stockImages(req, res, (error) => {
    if (!error) return next();
    return res.status(400).json({
      success: false,
      message: error.message || "Image upload failed",
    });
  });
};

physicalVsSystemStockRoutes.post(
  "/create",
  authMiddleware,
  uploadImages,
  createPhysicalVsSystemStockController,
);

physicalVsSystemStockRoutes.get(
  "/list",
  authMiddleware,
  physicalVsSystemStockListController,
);

physicalVsSystemStockRoutes.get(
  "/:id",
  authMiddleware,
  physicalVsSystemStockDetailController,
);

physicalVsSystemStockRoutes.put(
  "/update/:id",
  authMiddleware,
  uploadImages,
  updatePhysicalVsSystemStockController,
);

physicalVsSystemStockRoutes.delete(
  "/delete/:id",
  authMiddleware,
  deletePhysicalVsSystemStockController,
);

export default physicalVsSystemStockRoutes;
