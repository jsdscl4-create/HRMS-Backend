import mongoose from "mongoose";

/**
 * Daily snapshot of the Investment Report.
 * reportDate ("YYYY-MM-DD") is unique — one saved report per calendar day.
 */
const savedInvestmentReportSchema = new mongoose.Schema(
  {
    reportDate: { type: String, required: true, unique: true, trim: true },
    startDate: { type: String, trim: true, default: "" },
    endDate: { type: String, trim: true, default: "" },
    rows: { type: [mongoose.Schema.Types.Mixed], default: [] },
    totals: { type: mongoose.Schema.Types.Mixed, default: {} },
    generatedBy: { type: String, trim: true, default: "" },
  },
  { timestamps: true, collection: "saved-investment-reports" },
);

export const SavedInvestmentReport = mongoose.model(
  "SavedInvestmentReport",
  savedInvestmentReportSchema,
);
