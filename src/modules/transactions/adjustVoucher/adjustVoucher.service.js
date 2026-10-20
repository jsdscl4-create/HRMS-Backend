import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import {
  applyInvoiceKnockoff,
  resolveInvoiceAdjustKnockoff,
} from "../../../utils/knockoff.js";
import {
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../utils/voucherCode.js";
import { AdjustVoucherRepository } from "./adjustVoucher.repository.js";

const adjustVoucherRepository = new AdjustVoucherRepository();

const assertMonthOpen = async (voucherDate, userId) => {
  const closeMonths =
    await adjustVoucherRepository.findUserCloseMonths(userId);
  if (isMonthClosed(voucherDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }
};

const lineAmount = (line) => {
  const credit = Number(line?.Credit) || 0;
  const debit = Number(line?.Debit) || 0;
  return credit > 0 ? credit : debit;
};

const isAdvanceLine = (line) =>
  String(line?.ClientRef2 || "")
    .trim()
    .toLowerCase()
    .includes("advance");

const appendInvoiceRef = (clientRef2, invoice) => {
  const current = String(clientRef2 || "").trim();
  const inv = String(invoice || "").trim();
  if (!inv) return current;
  if (!current) return inv;
  if (
    current
      .split(",")
      .map((p) => p.trim())
      .includes(inv)
  ) {
    return current;
  }
  return `${current} , ${inv}`;
};

const applyOpeningInvoice = async ({
  opening,
  invoiceNumber,
  invoiceAmount,
  session,
}) => {
  const invoiceData = Array.isArray(opening.InvoiceData)
    ? [...opening.InvoiceData]
    : [];
  const idx = invoiceData.findIndex(
    (inv) => String(inv?.Invoice || "").trim() === invoiceNumber,
  );
  if (idx < 0) return false;

  const inv = { ...(invoiceData[idx].toObject?.() || invoiceData[idx]) };
  const remaining = Number(inv.RemaingAmount ?? inv.RemainingAmount ?? 0);
  if (invoiceAmount > remaining) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.adjustVoucherAmountExceedsInvoice}: ${invoiceNumber}. Required: ${invoiceAmount}, Remaining: ${remaining}`,
    );
  }

  const nextReceived =
    Number(inv.RecivedAmount || 0) + Number(invoiceAmount);
  const nextRemaining = Math.max(remaining - Number(invoiceAmount), 0);

  inv.RecivedAmount = Number(nextReceived.toFixed(2));
  inv.RemaingAmount = Number(nextRemaining.toFixed(2));
  invoiceData[idx] = inv;

  await adjustVoucherRepository.updateOpeningById(
    opening._id,
    invoiceData,
    session,
  );
  return true;
};

const applySalesInvoice = async ({
  salesInvoice,
  invoiceAmount,
  meta,
  session,
}) => {
  const total = Number(salesInvoice.TotalAmount) || 0;
  const received = Number(salesInvoice.RecivedAmount) || 0;
  const remaining =
    Number(salesInvoice.RemainingAmount) || Math.max(total - received, 0);

  if (invoiceAmount > remaining) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.adjustVoucherAmountExceedsInvoice}: ${salesInvoice.SalesInvoice}. Required: ${invoiceAmount}, Remaining: ${remaining}`,
    );
  }

  const nextReceived = received + invoiceAmount;
  const nextRemaining = Math.max(total - nextReceived, 0);
  const paymentDetail = Array.isArray(salesInvoice.PaymentDetail)
    ? [...salesInvoice.PaymentDetail]
    : [];

  paymentDetail.push({
    VoucherNumber: meta.VoucherNumber,
    VoucherType: meta.VoucherType,
    VoucherDate: meta.VoucherDate,
    Ref: meta.Ref || salesInvoice.SalesInvoice,
    amount: invoiceAmount,
    adjust: true,
    at: new Date(),
  });

  await adjustVoucherRepository.updateSalesInvoice(
    salesInvoice._id,
    {
      RecivedAmount: nextReceived,
      RemainingAmount: nextRemaining,
      PaymentDetail: paymentDetail,
    },
    session,
  );
};

const syncPaymentReceivedLine = async ({
  voucherId,
  entryId,
  invoice,
  invoiceAmount,
  session,
}) => {
  const paymentReceived =
    await adjustVoucherRepository.findPaymentReceivedByVoucher(
      voucherId,
      session,
    );
  if (!paymentReceived) return;

  paymentReceived.ReciptData = (paymentReceived.ReciptData || []).map(
    (item) => {
      if (Number(item.id) !== Number(entryId)) return item;
      const plain = item.toObject?.() || item;
      return {
        ...plain,
        ClientRef2: appendInvoiceRef(plain.ClientRef2, invoice),
        Remain: Number(plain.Remain || 0) + Number(invoiceAmount),
      };
    },
  );
  await adjustVoucherRepository.savePaymentReceived(paymentReceived, session);
};

export const adjustVoucherService = async (data, userId) => {
  const voucherNumber = String(data.voucherNumber || "").trim();
  const entryId = Number(data.entryId);
  const invoice = String(data.invoice || "").trim();
  const invoiceAmount = Number(data.invoiceAmount);

  const session = await mongoose.startSession();
  try {
    let voucherId;
    await session.withTransaction(async () => {
      const voucher = await adjustVoucherRepository.findVoucherByNumber(
        voucherNumber,
        session,
      );
      if (!voucher) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.adjustVoucherNotFound,
        );
      }

      await assertMonthOpen(voucher.VoucherDate, userId);

      const lines = Array.isArray(voucher.VoucharData)
        ? voucher.VoucharData
        : [];
      const lineIndex = lines.findIndex(
        (item) => Number(item.id) === entryId,
      );
      if (lineIndex < 0) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.adjustVoucherEntryNotFound,
        );
      }

      const line = lines[lineIndex];
      if (!isAdvanceLine(line)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.adjustVoucherNotAdvance,
        );
      }

      const advanceTotal = lineAmount(line);
      const used = Number(line.Remain || 0);
      const available = Math.max(advanceTotal - used, 0);
      if (invoiceAmount > available) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          `${labels.adjustVoucherAmountExceedsAdvance}. Required: ${invoiceAmount}, Available: ${available}`,
        );
      }

      const opening =
        await adjustVoucherRepository.findOpeningByInvoiceNumber(
          invoice,
          session,
        );
      if (opening) {
        const applied = await applyOpeningInvoice({
          opening,
          invoiceNumber: invoice,
          invoiceAmount,
          session,
        });
        if (!applied) {
          throw new AppError(
            HTTP_STATUS.NOT_FOUND,
            labels.adjustVoucherInvoiceNotFound,
          );
        }
      } else {
        const salesInvoice =
          await adjustVoucherRepository.findSalesInvoiceByNumber(
            invoice,
            session,
          );
        if (!salesInvoice) {
          throw new AppError(
            HTTP_STATUS.NOT_FOUND,
            labels.adjustVoucherInvoiceNotFound,
          );
        }

        await applySalesInvoice({
          salesInvoice,
          invoiceAmount,
          meta: {
            VoucherNumber: voucher.VoucherNumber,
            VoucherType: voucher.VoucherType,
            VoucherDate: voucher.VoucherDate,
            Ref: invoice,
          },
          session,
        });
      }

      const plainLine = line.toObject?.() || { ...line };
      lines[lineIndex] = {
        ...plainLine,
        ClientRef2: appendInvoiceRef(plainLine.ClientRef2, invoice),
        Remain: used + invoiceAmount,
        Ref: plainLine.Ref || invoice,
      };
      voucher.VoucharData = lines;
      await adjustVoucherRepository.saveVoucher(voucher, session);

      await syncPaymentReceivedLine({
        voucherId: voucher._id,
        entryId,
        invoice,
        invoiceAmount,
        session,
      });

      voucherId = voucher._id;
    });

    return await adjustVoucherRepository.findDetailedVoucherById(voucherId);
  } finally {
    session.endSession();
  }
};

const money = (n) => Math.round((Number(n) || 0) * 100) / 100;

const assertJvBalance = (rows) => {
  let TotalDebit = 0;
  let TotalCredit = 0;
  for (const line of rows || []) {
    TotalDebit += Number(line.Debit) || 0;
    TotalCredit += Number(line.Credit) || 0;
  }
  TotalDebit = money(TotalDebit);
  TotalCredit = money(TotalCredit);
  if (TotalDebit <= 0 || TotalCredit <= 0 || TotalDebit !== TotalCredit) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.journalVoucherBalanceInvalid,
    );
  }
  return { TotalDebit, TotalCredit };
};

const normalizeStatus = (value) => {
  if (value === undefined || value === null || value === "") return false;
  if (
    value === true ||
    value === "True" ||
    value === "true" ||
    value === "Post"
  ) {
    return true;
  }
  if (
    value === false ||
    value === "False" ||
    value === "false" ||
    value === "Unpost"
  ) {
    return false;
  }
  return Boolean(value);
};

/** Invoice adjust: JV create + knockoff against invoiceData.inv */
export const invoiceAdjustJvService = async (data, userId) => {
  await assertMonthOpen(data.VoucherDate, userId);
  const { TotalDebit, TotalCredit } = assertJvBalance(data.VoucharData);
  const invoiceData = resolveInvoiceAdjustKnockoff(
    data.invoiceData,
    data.VoucharData,
  );

  if (!invoiceData.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.adjustVoucherInvoiceDataRequired,
    );
  }

  const session = await mongoose.startSession();
  try {
    let createdId;
    await session.withTransaction(async () => {
      const prefix = getReceiptMonthPrefix("JV", data.VoucherDate);
      const lastNumber =
        await adjustVoucherRepository.findLastJvNumberForMonth(
          prefix,
          session,
        );
      const VoucherNumber = getNextReceiptVoucherNumber(
        "JV",
        data.VoucherDate,
        lastNumber,
      );

      const created = await adjustVoucherRepository.createVoucher(
        {
          VoucherType: "JV",
          VoucherNumber,
          VoucherDate: data.VoucherDate,
          Cheque: data.Cheque || "",
          Remarks: data.Remarks || "",
          Ref: data.Ref || "",
          status: normalizeStatus(data.status),
          VoucharData: data.VoucharData,
          TotalDebit,
          TotalCredit,
          invoiceData,
          createdBy: userId,
        },
        session,
      );

      await applyInvoiceKnockoff({
        invoiceData,
        meta: {
          VoucherNumber: created.VoucherNumber,
          VoucherType: "JV",
          VoucherDate: created.VoucherDate,
        },
        reverse: false,
        session,
      });

      createdId = created._id;
    });

    return await adjustVoucherRepository.findDetailedVoucherById(createdId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.journalVoucherAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};
