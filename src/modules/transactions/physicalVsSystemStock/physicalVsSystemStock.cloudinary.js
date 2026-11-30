import { v2 as cloudinary } from "cloudinary";

const text = (value) => (value == null ? "" : String(value).trim());

export const configureCloudinary = () => {
  const cloud_name = text(
    process.env.cloudName || process.env.CLOUDINARY_CLOUD_NAME,
  );
  const api_key = text(process.env.CLOUDINARY_API_KEY);
  const api_secret = text(process.env.CLOUDINARY_API_SECRET);
  if (!cloud_name || !api_key || !api_secret) {
    throw new Error("Cloudinary is not configured");
  }
  cloudinary.config({ cloud_name, api_key, api_secret });
  return cloudinary;
};

export const uploadBuffer = (file) =>
  new Promise((resolve, reject) => {
    const upload = configureCloudinary().uploader.upload_stream(
      { folder: "physical-vs-system-stock", resource_type: "image" },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(error || new Error("Cloudinary did not return a url"));
          return;
        }
        resolve({
          filename: file.originalname || "",
          type: file.mimetype || "",
          uri: result.secure_url,
        });
      },
    );
    upload.end(file.buffer);
  });

export const imagesFromFiles = async (files) => {
  const saved = [];
  for (const file of Array.isArray(files) ? files : []) {
    if (!file?.buffer) continue;
    saved.push(await uploadBuffer(file));
  }
  return saved;
};
