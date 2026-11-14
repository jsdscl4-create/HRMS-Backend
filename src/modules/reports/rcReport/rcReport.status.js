import { rcReportPostedValues } from "../../../constants/RcReport.constants.js";
import { isRcPosted } from "../../../utils/stock.js";

const text = (value) => String(value ?? "").trim();

/** Display label: Posted vs Pending (includes legacy "invoice"). */
export const rcStatusLabel = (postStatus) =>
  isRcPosted(postStatus) ? "Posted" : "Pending";

/**
 * Status filter accepts Both | true/false | Posted/Unposted/Pending/Draft/invoice.
 * DB stores mixed bool + strings ("invoice", "true", "false").
 */
export const rcPostStatusMatch = (status) => {
  if (status == null || status === "") return null;
  const raw = text(status);
  if (!raw || raw.toLowerCase() === "both" || raw.toLowerCase() === "all") {
    return null;
  }

  const lower = raw.toLowerCase();
  const wantsPosted =
    lower === "true" ||
    lower === "1" ||
    lower === "post" ||
    lower === "posted" ||
    lower === "invoice" ||
    status === true ||
    status === 1;

  const wantsUnposted =
    lower === "false" ||
    lower === "0" ||
    lower === "pending" ||
    lower === "unposted" ||
    lower === "unpost" ||
    lower === "draft" ||
    status === false ||
    status === 0;

  if (wantsPosted) {
    return { PostStatus: { $in: rcReportPostedValues } };
  }
  if (wantsUnposted) {
    return { PostStatus: { $nin: rcReportPostedValues } };
  }

  // Legacy string compare fallback.
  return { PostStatus: status };
};
