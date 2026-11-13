import { UnrecoverableError, Worker } from "bullmq";
import { Distributor } from "../modules/setups/distributorSetups/distributor/distributor.model.js";
import { createRedisConnection } from "../queues/redis.connection.js";
import {
  DISTRIBUTOR_INVOICE_AGING_SMS_JOB,
  SMS_QUEUE_NAME,
} from "../queues/sms.queue.js";
import { sendSms } from "../services/sms/textbee.client.js";
import { checkCreditLimit } from "../utils/distributorCredit.js";
import { formatSmsPhone } from "../utils/formatSmsPhone.js";

const formatAmount = (n) => {
  const num = Number(n) || 0;
  return num.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
};

const resolvePhone = (dist) => {
  const raw = dist?.MobilePhoneNo || dist?.MobileNo1 || "";
  return formatSmsPhone(raw);
};

const buildAgingMessage = ({ dist, invoiceCode, credit }) => {
  const name = dist?.DistrbutorName || "Distributor";
  const pending = formatAmount(credit?.pending);
  const agingRemaining = credit?.agingRemaining ?? 0;
  const creditDays = credit?.creditDays ?? 0;
  const codePart = invoiceCode ? ` Invoice ${invoiceCode}.` : "";
  return (
    `Dear ${name},${codePart} Your outstanding pending amount is Rs ${pending}.` +
    ` Aging remaining: ${agingRemaining}/${creditDays} days.`
  );
};

const processDistributorInvoiceAgingSms = async (job) => {
  const { distributorId, invoiceCode, invoiceDate } = job.data || {};
  if (!distributorId) {
    throw new UnrecoverableError("Missing distributorId in SMS job payload");
  }

  const dist = await Distributor.findById(distributorId).lean();
  if (!dist) {
    throw new UnrecoverableError(
      `Distributor not found: ${distributorId}`,
    );
  }

  // Same gate as Sale Order credit UI: only distributors with credit + aging days
  const creditDays = Number(dist.CreditDays) || 0;
  if (dist.checkCredit !== true || creditDays <= 0) {
    console.log(
      `[sms] job=${job.id} skip: checkCredit=${dist.checkCredit} creditDays=${creditDays} distributor=${distributorId}`,
    );
    return {
      skipped: true,
      reason: "distributor_has_no_credit_or_aging",
      checkCredit: dist.checkCredit === true,
      creditDays,
    };
  }

  const phone = resolvePhone(dist);
  if (!phone) {
    throw new UnrecoverableError(
      `No valid mobile for distributor ${distributorId}`,
    );
  }

  const asOf = invoiceDate ? new Date(invoiceDate) : new Date();
  const credit = await checkCreditLimit(dist, 0, asOf);
  const message = buildAgingMessage({ dist, invoiceCode, credit });

  console.log(
    `[sms] job=${job.id} sending to ${phone} pending=${credit.pending} agingRemaining=${credit.agingRemaining}/${credit.creditDays} invoice=${invoiceCode || "-"}`,
  );

  try {
    const result = await sendSms({ recipients: [phone], message });
    console.log(
      `[sms] job=${job.id} sent ok pending=${credit.pending}`,
      result,
    );
    return {
      phone,
      pending: credit.pending,
      agingRemaining: credit.agingRemaining,
      result,
    };
  } catch (err) {
    if (
      err?.code === "TEXTBEE_CONFIG_MISSING" ||
      err?.code === "TEXTBEE_NO_RECIPIENT" ||
      err?.code === "TEXTBEE_EMPTY_MESSAGE"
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
      if (job.name === DISTRIBUTOR_INVOICE_AGING_SMS_JOB) {
        return processDistributorInvoiceAgingSms(job);
      }
      throw new UnrecoverableError(`Unknown SMS job name: ${job.name}`);
    },
    {
      connection: createRedisConnection(),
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
