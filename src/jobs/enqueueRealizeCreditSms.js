import {
  SALES_INVOICE_REALIZE_CREDIT_SMS_JOB,
  getSmsQueue,
} from "../queues/sms.queue.js";

const alreadyQueued = (err) =>
  /already exists|already waiting|jobid/i.test(String(err?.message || ""));

const withTimeout = (promise, ms) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Redis is not available")),
      ms,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });

/**
 * Push realize-credit SMS jobs onto the "sms" queue.
 * Does not send. Redis failures throw so the caller can soft-fail the HTTP response.
 */
export const enqueueRealizeCreditSmsJobs = async (jobs = []) => {
  if (String(process.env.SMS_ENABLED || "") !== "true") {
    return { skipped: true, reason: "SMS_ENABLED is not true", enqueued: 0 };
  }

  const valid = (jobs || []).filter((job) => job?.clientId && job?.jobKey);
  if (!valid.length) {
    return { skipped: true, reason: "no valid jobs", enqueued: 0 };
  }

  const queue = getSmsQueue();
  let enqueued = 0;

  for (const data of valid) {
    try {
      await withTimeout(
        queue.add(SALES_INVOICE_REALIZE_CREDIT_SMS_JOB, data, {
          jobId: data.jobKey,
        }),
        2500,
      );
      enqueued += 1;
    } catch (err) {
      if (alreadyQueued(err)) {
        enqueued += 1;
        continue;
      }
      throw err;
    }
  }

  return { skipped: false, enqueued };
};
