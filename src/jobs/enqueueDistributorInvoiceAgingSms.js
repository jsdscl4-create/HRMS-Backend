import {
  DISTRIBUTOR_INVOICE_AGING_SMS_JOB,
  getSmsQueue,
} from "../queues/sms.queue.js";

/**
 * Enqueue aging/pending SMS after a distributor sale invoice is created.
 * Never throws into the invoice flow — Redis/SMS failures are logged only.
 */
export const enqueueDistributorInvoiceAgingSms = async (payload = {}) => {
  const { invoiceId, distributorId, invoiceCode, invoiceDate } = payload;
  console.log(
    `[sms] enqueue requested invoice=${invoiceCode || invoiceId || "-"} distributor=${distributorId || "-"} SMS_ENABLED=${process.env.SMS_ENABLED}`,
  );

  if (process.env.SMS_ENABLED !== "true") {
    console.log("[sms] skip enqueue: set SMS_ENABLED=true in .env and restart API");
    return null;
  }

  if (!invoiceId || !distributorId) {
    console.warn(
      "[sms] skip enqueue: missing invoiceId or distributorId",
      payload,
    );
    return null;
  }

  try {
    const queue = getSmsQueue();
    const job = await queue.add(DISTRIBUTOR_INVOICE_AGING_SMS_JOB, {
      invoiceId: String(invoiceId),
      distributorId: String(distributorId),
      invoiceCode: invoiceCode || "",
      invoiceDate: invoiceDate || null,
    });
    console.log(
      `[sms] enqueued ${DISTRIBUTOR_INVOICE_AGING_SMS_JOB} job=${job.id} invoice=${invoiceCode || invoiceId}`,
    );
    return job;
  } catch (err) {
    console.warn(
      "[sms] enqueue failed (invoice create unaffected):",
      err?.message || err,
    );
    return null;
  }
};
