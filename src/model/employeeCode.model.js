import mongoose from "mongoose";

const employeeCodeSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

export const EmployeeCode = mongoose.model(
  "employeeCode",
  employeeCodeSchema,
);
