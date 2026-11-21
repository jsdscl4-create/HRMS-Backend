import { ActivityLog } from "../modules/reports/accountReports/logReport/activityLog.model.js";

/**
 * Best-effort activity log writer (parity with old logModal.create).
 * Never throws into the business transaction — logging failure is swallowed.
 */
export const writeActivityLog = async (
  {
    userId,
    action,
    page,
    refNumber,
    responseStatus = 200,
    payload,
  } = {},
  session = null,
) => {
  try {
    const doc = {
      userId: userId || undefined,
      action: String(action || "").trim() || "update",
      Page: String(page || "").trim() || "Unknown",
      RefNumber: String(refNumber || "").trim(),
      responseStatus:
        responseStatus == null ? 200 : Number(responseStatus) || 200,
      createdAt: new Date(),
    };
    if (payload !== undefined) doc.payload = payload;

    if (session) {
      await ActivityLog.create([doc], { session });
    } else {
      await ActivityLog.create(doc);
    }
  } catch (error) {
    console.error("[activityLog] write failed:", error?.message || error);
  }
};

export default writeActivityLog;
