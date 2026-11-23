export const accountSummaryDefaultLimit = 100;
export const accountSummaryMaxLimit = 500;
export const accountSummaryExportBatch = 500;

export const accountSummaryStages = [
  "StageAll",
  "Stage1",
  "Stage2",
  "Stage3",
  "Stage4",
];

export const accountSummarySortFields = [
  "accountCode",
  "accountName",
  "opening",
  "debit",
  "credit",
  "balance",
];

export const normalizeAccountSummaryStage = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "Stage4";
  if (raw === "0" || raw.toLowerCase() === "stageall") return "StageAll";
  if (/^stage[1-4]$/i.test(raw)) {
    return `Stage${raw.replace(/\D/g, "")}`;
  }
  if (/^[1-4]$/.test(raw)) return `Stage${raw}`;
  return "Stage4";
};

export const stageNumberOf = (stage) => {
  const normalized = normalizeAccountSummaryStage(stage);
  if (normalized === "StageAll") return "";
  return normalized.replace("Stage", "");
};
