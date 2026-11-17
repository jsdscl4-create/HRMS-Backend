import { UnrecoverableError, Worker } from "bullmq";
import { Customer } from "../modules/setups/customerSetups/customer/customer.model.js";
import { SalesInvoice } from "../modules/transactions/saleInvoice/salesInvoice.model.js";
import { createRedisConnection } from "../queues/redis.connection.js";
import {
  SALES_INVOICE_REALIZE_CREDIT_SMS_JOB,
  SMS_QUEUE_NAME,
} from "../queues/sms.queue.js";
import { sendSms } from "../services/sms/textbee.client.js";
import { formatSmsPhone } from "../utils/formatSmsPhone.js";

const formatAmount = (value) =>
  (Number(value) || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });

const buildMessage = ({
  customerName,
  salesInvoiceNumber,
  invoiceAmount,
  creditAmount,
}) => {
  const company =
    process.env.SMS_COMPANY_NAME?.trim() || "Pearl Dynamic (Pvt)";
  return (
    `${company}: Dear ${customerName}, your Invoice ${salesInvoiceNumber} amount is Rs ${formatAmount(invoiceAmount)}. ` +
    `Your remaining credit after this payment is Rs ${formatAmount(creditAmount)}.`
  );
};

const processRealizeCreditSms = async (job) => {
  const data = job.data || {};
  if (!data.clientId) {
    throw new UnrecoverableError("Missing customer id in SMS job payload");
  }

  const client = await Customer.findById(data.clientId)
    .select("phone CutomerName")
    .lean();
  if (!client) {
    throw new UnrecoverableError(`Customer not found: ${data.clientId}`);
  }

  const phone = formatSmsPhone(client.phone);
  if (!phone) {
    throw new UnrecoverableError(
      `No valid customer phone for ${data.clientId}`,
    );
  }

  const invoiceLookup = [
    ...(data.SalesInvoice ? [{ SalesInvoice: data.SalesInvoice }] : []),
    ...(data.SalesFlowRef ? [{ SalesFlowRef: data.SalesFlowRef }] : []),
  ];
  const invoice = invoiceLookup.length
    ? await SalesInvoice.findOne({ $or: invoiceLookup })
        .select("SalesInvoice SalesFlowRef TotalAmount")
        .lean()
    : null;

  const message = buildMessage({
    customerName: client.CutomerName || data.customerName || "Customer",
    salesInvoiceNumber:
      invoice?.SalesInvoice || data.SalesInvoice || data.SalesFlowRef || "",
    invoiceAmount: Number(invoice?.TotalAmount) || Number(data.invoiceAmount) || 0,
    creditAmount: data.creditAmount,
  });

  console.log(
    `[sms] job=${job.id} sending to customer ${phone} invoice=${data.SalesFlowRef || "-"} credit=${data.creditAmount}`,
  );

  try {
    const result = await sendSms({ recipients: [phone], message });
    return {
      sent: true,
      recipientType: "customer",
      phone,
      result,
    };
  } catch (err) {
    if (
      err?.code === "TEXTBEE_CONFIG_MISSING" ||
      err?.code === "TEXTBEE_NO_RECIPIENT" ||
      err?.code === "TEXTBEE_EMPTY_MESSAGE" ||
      err?.code === "TEXTBEE_UNRECOVERABLE"
    ) {
      throw new UnrecoverableError(err.message);
    }
    throw err;
  }
};

export const startSmsWorker = () => {
  const worker = new Worker(
    SMS_QUEUE_NAME,
    async (job) => {
      if (job.name === SALES_INVOICE_REALIZE_CREDIT_SMS_JOB) {
        return processRealizeCreditSms(job);
      }
      console.log(`[sms] job=${job.id} skip unknown name=${job.name}`);
      return { skipped: true, reason: "unknown_job" };
    },
    {
      connection: createRedisConnection({ blocking: true }),
      concurrency: 5,
    },
  );

  worker.on("completed", (job) => {
    console.log(`[sms] job=${job.id} completed name=${job.name}`);
  });

  worker.on("failed", (job, err) => {
    console.error(
      `[sms] job=${job?.id} failed name=${job?.name} attempt=${job?.attemptsMade}:`,
      err?.message || err,
    );
  });

  worker.on("error", (err) => {
    console.error("[sms] worker error:", err?.message || err);
  });

  console.log(`[sms] worker listening on queue "${SMS_QUEUE_NAME}"`);
  return worker;
};
