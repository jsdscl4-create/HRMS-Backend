import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { SalesInvoice } from "../modules/transactions/saleInvoice/salesInvoice.model.js";

const idOf = (value) => String(value?._id || value || "").trim();

const knockoffAmountOf = (row) =>
  Number(
    row?.amount ??
      row?.ReceivedAmount ??
      row?.RecivedAmount ??
      row?.knockoffAmount ??
      row?.paidAmount ??
      row?.Credit ??
      row?.Debit ??
      0,
  ) || 0;

const invoiceRefOf = (row) =>
  String(
    row?.Ref ||
      row?.Slip ||
      row?.SalesFlowRef ||
      row?.SalesInvoice ||
      row?.invoiceRef ||
      "",
  ).trim();

const isAdvanceRef = (ref) =>
  String(ref || "")
    .trim()
    .toLowerCase() === "advance";

/**
 * VoucharData se knockoff rows: jahan Ref ya Slip diya ho
 * amount = Credit (warna Debit)
 */
export const buildKnockoffFromVoucharData = (voucharData = []) => {
  const rows = [];
  for (const line of voucharData || []) {
    const ref = invoiceRefOf(line);
    if (!ref || isAdvanceRef(ref)) continue;

    const credit = Number(line.Credit) || 0;
    const debit = Number(line.Debit) || 0;
    const amount = credit > 0 ? credit : debit;
    if (amount <= 0) continue;

    rows.push({
      Ref: ref,
      Slip: String(line.Slip || "").trim(),
      SalesFlowRef: ref,
      SalesInvoice: ref,
      invoiceRef: ref,
      amount,
      Credit: credit,
      Debit: debit,
    });
  }
  return rows;
};

const findSalesInvoice = async (row, session) => {
  const byId = idOf(row.salesInvoiceId || row.invoiceId || row._id);
  if (byId && /^[a-fA-F0-9]{24}$/.test(byId)) {
    return SalesInvoice.findById(byId).session(session ?? null);
  }

  const ref = invoiceRefOf(row);
  if (!ref) return null;

  // Ref / Slip = SalesFlowRef ya SalesInvoice number
  return SalesInvoice.findOne({
    $or: [{ SalesFlowRef: ref }, { SalesInvoice: ref }],
  }).session(session ?? null);
};

const applyOne = async ({ invoice, amount, meta, reverse }, session) => {
  const total = Number(invoice.TotalAmount) || 0;
  const received = Number(invoice.RecivedAmount) || 0;
  const remaining =
    Number(invoice.RemainingAmount) || Math.max(total - received, 0);

  let nextReceived;
  let nextRemaining;
  let nextPaymentDetail = Array.isArray(invoice.PaymentDetail)
    ? [...invoice.PaymentDetail]
    : [];

  if (reverse) {
    nextReceived = received - amount;
    if (nextReceived < 0) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.knockoffReverseFailed}: ${invoice.SalesInvoice}`,
      );
    }
    nextRemaining = Math.max(total - nextReceived, 0);
    nextPaymentDetail = nextPaymentDetail.filter(
      (p) => String(p?.VoucherNumber || "") !== String(meta.VoucherNumber || ""),
    );
  } else {
    if (amount > remaining) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.knockoffAmountExceedsRemaining}: ${invoice.SalesInvoice}. Required: ${amount}, Remaining: ${remaining}`,
      );
    }
    nextReceived = received + amount;
    nextRemaining = Math.max(total - nextReceived, 0);
    nextPaymentDetail.push({
      VoucherNumber: meta.VoucherNumber,
      VoucherType: meta.VoucherType,
      VoucherDate: meta.VoucherDate,
      Ref: meta.Ref || "",
      amount,
      at: new Date(),
    });
  }

  await SalesInvoice.findByIdAndUpdate(
    invoice._id,
    {
      RecivedAmount: nextReceived,
      RemainingAmount: nextRemaining,
      PaymentDetail: nextPaymentDetail,
    },
    { session, new: true },
  );
};

export const applyInvoiceKnockoff = async ({
  invoiceData = [],
  meta = {},
  reverse = false,
  session,
}) => {
  const rows = Array.isArray(invoiceData) ? invoiceData : [];
  if (!rows.length) return;

  for (const row of rows) {
    const amount = knockoffAmountOf(row);
    if (amount <= 0) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.knockoffAmountInvalid);
    }

    const invoice = await findSalesInvoice(row, session);
    if (!invoice) {
      throw new AppError(
        HTTP_STATUS.NOT_FOUND,
        `${labels.knockoffInvoiceNotFound}: ${invoiceRefOf(row)}`,
      );
    }

    await applyOne(
      {
        invoice,
        amount,
        meta: { ...meta, Ref: invoiceRefOf(row) },
        reverse,
      },
      session,
    );
  }
};
