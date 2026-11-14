export const rcReportDefaultLimit = 100;
export const rcReportMaxLimit = 1000;
export const rcReportExportBatch = 2000;

export const rcReportSortFields = [
  "invoice",
  "date",
  "productName",
  "vendor",
  "Store",
  "Location",
  "Box",
  "carton",
  "status",
];

/** Values treated as Posted when filtering or labeling. */
export const rcReportPostedValues = [
  true,
  "true",
  "True",
  "TRUE",
  "1",
  "Post",
  "Posted",
  "posted",
  "invoice",
  "Invoice",
];
