import { enqueueRealizeCreditSmsService } from "./realizeCreditSms.service.js";

/**
 * POST /api/Sms/EnqueueRealizeCreditSms
 * Always HTTP 200. Payment realize must not fail when SMS enqueue fails.
 */
export const enqueueRealizeCreditSmsController = async (req, res) => {
  try {
    const result = await enqueueRealizeCreditSmsService(req.body);
    return res.status(200).json({
      status: result.status !== false,
      ...result,
    });
  } catch (err) {
    console.error("[EnqueueRealizeCreditSms]", err);
    return res.status(200).json({
      status: false,
      enqueued: 0,
      candidates: 0,
      eligible: 0,
      error: err?.message || "SMS enqueue failed",
    });
  }
};
