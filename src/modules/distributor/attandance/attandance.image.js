import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { configureCloudinary } from "../../transactions/physicalVsSystemStock/physicalVsSystemStock.cloudinary.js";
import { DistributorOrderBooker } from "../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";

const text = (value) => (value == null ? "" : String(value).trim());

const isCloudinaryUrl = (uri) =>
  /^https?:\/\/res\.cloudinary\.com\//i.test(uri);

const bookerFolder = (name) => {
  const clean = text(name)
    .replace(/[\\/#?&%<>:"|]+/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 80);
  return `attendance/${clean || "order-booker"}`;
};

const saveBufferLocal = (file, bookerName) => {
  const clean =
    text(bookerName).replace(/[^\w.\- ]+/g, "_").trim() || "order-booker";
  const dir = path.join(process.cwd(), "uploads", "attendance", clean);
  fs.mkdirSync(dir, { recursive: true });
  const safe = path
    .basename(file.originalname || "attendance.jpg")
    .replace(/[^\w.\-]+/g, "_");
  const filename = `${Date.now()}-${safe}`;
  fs.writeFileSync(path.join(dir, filename), file.buffer);
  return `uploads/attendance/${clean}/${filename}`;
};

const uploadBuffer = (file, bookerName) =>
  new Promise((resolve, reject) => {
    const upload = configureCloudinary().uploader.upload_stream(
      { folder: bookerFolder(bookerName), resource_type: "image" },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(error || new Error("Cloudinary did not return a url"));
          return;
        }
        resolve(result.secure_url);
      },
    );
    upload.end(file.buffer);
  });

export const resolveOrderBookerName = async (id, fallback) => {
  if (mongoose.Types.ObjectId.isValid(text(id))) {
    const booker = await DistributorOrderBooker.findById(id)
      .select("OrderBookerName")
      .lean();
    if (booker?.OrderBookerName) return booker.OrderBookerName;
  }
  return text(fallback);
};

export const resolveAttendanceImageUrl = async (req, bookerName) => {
  if (req.file?.buffer?.length) {
    try {
      return await uploadBuffer(req.file, bookerName);
    } catch (error) {
      console.error(error);
      return saveBufferLocal(req.file, bookerName);
    }
  }

  const existing = text(req.body?.imageUrl || req.body?.uri);
  if (!existing) return "";
  if (isCloudinaryUrl(existing)) return existing;

  if (/^https?:\/\//i.test(existing) || existing.startsWith("data:image/")) {
    const result = await configureCloudinary().uploader.upload(existing, {
      folder: bookerFolder(bookerName),
      resource_type: "image",
    });
    if (!result?.secure_url) throw new Error("Cloudinary did not return a url");
    return result.secure_url;
  }

  return "";
};
