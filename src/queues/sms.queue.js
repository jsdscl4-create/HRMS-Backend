import { Queue } from "bullmq";
import { createRedisConnection } from "./redis.connection.js";

export const SMS_QUEUE_NAME = "sms";
export const DISTRIBUTOR_INVOICE_AGING_SMS_JOB = "distributorInvoiceAgingSms";

let smsQueue;

export const getSmsQueue = () => {
  if (!smsQueue) {
    smsQueue = new Queue(SMS_QUEUE_NAME, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 5000,
        },
        removeOnComplete: { count: 200 },
        removeOnFail: { count: 500 },
      },
    });
  }
  return smsQueue;
};
