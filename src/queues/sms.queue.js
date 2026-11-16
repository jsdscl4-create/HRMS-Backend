import { Queue } from "bullmq";
import { createRedisConnection } from "./redis.connection.js";

export const SMS_QUEUE_NAME = "sms";
export const SALES_INVOICE_REALIZE_CREDIT_SMS_JOB =
  "salesInvoiceRealizeCreditSms";

let smsQueue;
let connection;

const connectionAlive = (client) =>
  client && client.status !== "end" && client.status !== "close";

export const getSmsQueue = () => {
  if (smsQueue && connectionAlive(connection)) return smsQueue;

  connection = createRedisConnection();
  smsQueue = new Queue(SMS_QUEUE_NAME, {
    connection,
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
  return smsQueue;
};
