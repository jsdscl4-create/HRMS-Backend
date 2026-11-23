import mongoose from "mongoose";

/** Legacy collection model name: Attandance → attandances */
const attendanceSchema = new mongoose.Schema(
  {
    UserId: String,
    orderBookerId: String,
    bookername: String,
    latitude: String,
    longitude: String,
    time: String,
    date: String,
    markingType: String,
    location: String,
    imageUrl: String,
    uri: String,
  },
  { strict: false, timestamps: false },
);

export const Attandance =
  mongoose.models.Attandance ||
  mongoose.model("Attandance", attendanceSchema);
