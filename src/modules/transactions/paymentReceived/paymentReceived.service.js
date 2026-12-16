import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import {
  applyInvoiceKnockoff,
  buildKnockoffFromVoucharData,
} from "../../../utils/knockoff.js";
import { writeActivityLog } from "../../../utils/activityLog.js";
import {
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../utils/voucherCode.js";
import { PaymentReceivedRepository } from "./paymentReceived.repository.js";

const paymentReceivedRepository = new PaymentReceivedRepository();

const assertMonthOpen = async (reciptDate, userId) => {
  const closeMonths =
    await paymentReceivedRepository.findUserCloseMonths(userId);
  if (isMonthClosed(reciptDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }
};

const isAdvanceReceipt = (reciptData = []) =>
  reciptData.some(
    (line) => String(line?.ClientRef2 || "").trim().toLowerCase() === "advance",
  );

const knockoffMeta = (doc) => ({
  VoucherNumber: doc.ReciptNumber,
  VoucherType: "PRC",
  VoucherDate: doc.ReciptDate,
});

const totalsFromLines = (rows = []) => {
  let TotalDebit = 0;
  let TotalCredit = 0;
  for (const line of rows) {
    TotalDebit += Number(line.Debit) || 0;
    TotalCredit += Number(line.Credit) || 0;
  }
  return { TotalDebit, TotalCredit };
};

export const createPaymentReceivedService = async (data, userId) => {
  await assertMonthOpen(data.ReciptDate, userId);

  const isAdvance = isAdvanceReceipt(data.ReciptData);
  const knockoffRows = isAdvance
    ? []
    : buildKnockoffFromVoucharData(data.ReciptData);

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const prefix = getReceiptMonthPrefix("PRC", data.ReciptDate);
      const lastNumber =
        await paymentReceivedRepository.findLastReciptNumber(prefix, session);
      const ReciptNumber = getNextReceiptVoucherNumber(
        "PRC",
        data.ReciptDate,
        lastNumber,
      );

      created = await paymentReceivedRepository.create(
        {
          Ref: data.Ref || "",
          ReciptNumber,
          ReciptDate: data.ReciptDate,
          PaidTo: data.PaidTo || "",
          ReciptMainAccount: data.ReciptMainAccount,
          ReciptData: data.ReciptData,
          Type: data.Type || "",
          forDis: data.forDis || "No",
          status: "Pending",
          isAdvance,
          createdBy: userId,
        },
        session,
      );

      // advance: knockoff nahi; non-advance: knockoff, voucher baad me
      if (!isAdvance && knockoffRows.length) {
        await applyInvoiceKnockoff({
          invoiceData: knockoffRows,
          meta: knockoffMeta(created),
          reverse: false,
          session,
        });
      }

      await writeActivityLog(
        {
          userId,
          action: "create",
          page: "PaymentReciept",
          refNumber: created.ReciptNumber,
          responseStatus: 200,
          payload: { ReciptNumber: created.ReciptNumber },
        },
        session,
      );
    });

    return await paymentReceivedRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.paymentReceivedAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const postPaymentReceivedVoucherService = async (data, userId) => {
  const { paymentReceivedId, status, RejectReson } = data;
  const session = await mongoose.startSession();
  try {
    let resultId;
    await session.withTransaction(async () => {
      const doc = await paymentReceivedRepository.findById(
        paymentReceivedId,
        session,
      );
      if (!doc) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.paymentReceivedNotFound,
        );
      }
      if (doc.status !== "Pending") {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.paymentReceivedAlreadyProcessed,
        );
      }

      await assertMonthOpen(doc.ReciptDate, userId);

      if (status === "Rejected") {
        if (!doc.isAdvance) {
          const knockoffRows = buildKnockoffFromVoucharData(doc.ReciptData);
          await applyInvoiceKnockoff({
            invoiceData: knockoffRows,
            meta: knockoffMeta(doc),
            reverse: true,
            session,
          });
        }

        await paymentReceivedRepository.updateById(
          doc._id,
          {
            status: "Rejected",
            RejectReson: RejectReson || "",
          },
          session,
        );
        await writeActivityLog(
          {
            userId,
            action: "reject",
            page: "PaymentReciept",
            refNumber: doc.ReciptNumber,
            responseStatus: 200,
            payload: { RejectReson: RejectReson || "" },
          },
          session,
        );
        resultId = doc._id;
        return;
      }

      // Accepted → voucher create (knockoff pehle create pe ho chuka / advance pe skip)
      const { TotalDebit, TotalCredit } = totalsFromLines(doc.ReciptData);
      const voucher = await paymentReceivedRepository.createVoucher(
        {
          VoucherType: "PRC",
          VoucherNumber: doc.ReciptNumber,
          VoucherDate: doc.ReciptDate,
          PaidTo: doc.PaidTo || "",
          Ref: doc.Ref || "",
          Type: doc.Type || "",
          VoucherMainAccount: doc.ReciptMainAccount,
          VoucharData: doc.ReciptData,
          TotalDebit,
          TotalCredit,
          status: true,
          createdBy: userId,
        },
        session,
      );

      await paymentReceivedRepository.updateById(
        doc._id,
        {
          status: "Accepted",
          Voucher: voucher._id,
          RejectReson: "",
        },
        session,
      );
      await writeActivityLog(
        {
          userId,
          action: "Post",
          page: "PaymentReciept",
          refNumber: voucher.VoucherNumber || doc.ReciptNumber,
          responseStatus: 200,
          payload: { ReciptNumber: doc.ReciptNumber },
        },
        session,
      );
      resultId = doc._id;
    });

    return await paymentReceivedRepository.findDetailedById(resultId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.paymentReceivedVoucherExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const paymentReceivedListService = async (query = {}) => {
  const pageRaw = query.page;
  const limitRaw = query.limit;
  const hasPaging =
    pageRaw !== undefined &&
    pageRaw !== null &&
    String(pageRaw).trim() !== "" &&
    limitRaw !== undefined &&
    limitRaw !== null &&
    String(limitRaw).trim() !== "";

  // No page/limit → full list (realize payment, etc.)
  if (!hasPaging) {
    return await paymentReceivedRepository.findAll();
  }

  return await paymentReceivedRepository.findPage({
    page: pageRaw,
    limit: limitRaw,
    forDis: query.forDis,
    search: query.search,
  });
};

export const paymentReceivedDetailService = async (paymentReceivedId) => {
  const raw = String(paymentReceivedId ?? "").trim();
  let doc = await paymentReceivedRepository.findDetailedById(raw);
  if (!doc && raw) {
    doc = await paymentReceivedRepository.findDetailedByVoucherId(raw);
  }
  if (!doc && raw) {
    doc = await paymentReceivedRepository.findDetailedByReciptNumber(raw);
  }
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.paymentReceivedNotFound);
  }
  return doc;
};
