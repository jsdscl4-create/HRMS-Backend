import mongoose from "mongoose";

/** Legacy collection model name: Attandance → attandances (keep Attandance spelling). */
const attendanceSchema = new mongoose.Schema(
  {
    UserId: { type: String, required: true },
    orderBookerId: String,
    bookername: String,
    latitude: { type: String, required: true },
    longitude: { type: String, required: true },
    time: { type: String, required: true },
    date: { type: String, required: true },
    markingType: String,
    location: String,
    imageUrl: { type: String, required: true },
    uri: String,
    image: String,
    /** Schema typo kept for JS-ERP compatibility */
    Exrtact: String,
    extracted: String,
    processedAt: String,
  },
  { strict: false, timestamps: false },
);

export const Attandance =
  mongoose.models.Attandance ||
  mongoose.model("Attandance", attendanceSchema);
