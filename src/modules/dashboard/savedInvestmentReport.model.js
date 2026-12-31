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
  // Must match JS-ERP SavedInvestmentReportModal default collection
  // (`savedinvestmentreports`). The earlier `saved-investment-reports`
  // name left this model empty while Between / old reports read the legacy
  // collection — causing "No saved Investment Report found".
  { timestamps: true, collection: "savedinvestmentreports" },
);

export const SavedInvestmentReport = mongoose.model(
  "SavedInvestmentReport",
  savedInvestmentReportSchema,
);
