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
import { money } from "../../../utils/number.js";
import {
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../utils/voucherCode.js";
import { applyTransporterControlAccounts } from "../../../utils/applyTransporterControlAccount.js";
import { orderJournalVoucherLines } from "../../../utils/voucherLineOrder.js";
import { JournalVoucherRepository } from "./journalVoucher.repository.js";

const journalVoucherRepository = new JournalVoucherRepository();

const assertJvBalance = (rows) => {
  let TotalDebit = 0;
  let TotalCredit = 0;

  for (const line of rows || []) {
    const debit = Number(line.Debit) || 0;
    const credit = Number(line.Credit) || 0;
    if (debit < 0 || credit < 0) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.journalVoucherAmountNegative,
      );
    }
    TotalDebit += debit;
    TotalCredit += credit;
  }

  TotalDebit = money(TotalDebit);
  TotalCredit = money(TotalCredit);

  if (TotalDebit !== TotalCredit) {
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
    value === 1 ||
    value === "True" ||
    value === "true" ||
    value === "1" ||
    value === "Post"
  ) {
    return true;
  }
  if (
    value === false ||
    value === 0 ||
    value === "False" ||
    value === "false" ||
    value === "0" ||
    value === "Unpost"
  ) {
    return false;
  }
  return Boolean(value);
};

const isPosted = (status) => normalizeStatus(status) === true;

const assertMonthOpen = async (voucherDate, userId) => {
  const closeMonths =
    await journalVoucherRepository.findUserCloseMonths(userId);
  if (isMonthClosed(voucherDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }
};

/** Persist calendar day only (YYYY-MM-DD → UTC midnight Date) — no TZ day-shift. */
const normalizeVoucherDate = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return new Date(`${y}-${m}-${d}T00:00:00.000Z`);
  }
  const day = String(value ?? "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return value;
  return new Date(`${day}T00:00:00.000Z`);
};

const knockoffMeta = (voucher) => ({
  VoucherNumber: voucher.VoucherNumber,
  VoucherType: "JV",
  VoucherDate: voucher.VoucherDate,
});

/** JV: Slip is reference only — knockoff invoice comes from Ref. */
const jvKnockoff = (rows) =>
  buildKnockoffFromVoucharData(
    (rows || []).map((row) => {
      const line =
        typeof row?.toObject === "function" ? row.toObject() : { ...row };
      delete line.Slip;
      return line;
    }),
  );

export const createJournalVoucherService = async (data, userId) => {
  const voucherDate = normalizeVoucherDate(data.VoucherDate);
  await assertMonthOpen(voucherDate, userId);
  const VoucharData = orderJournalVoucherLines(
    await applyTransporterControlAccounts(data.VoucharData),
  );
  const { TotalDebit, TotalCredit } = assertJvBalance(VoucharData);
  // JV knockoff: Ref only (Slip is reference; invoice adjust alag API me hai)
  const invoiceData = jvKnockoff(VoucharData);

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const prefix = getReceiptMonthPrefix("JV", voucherDate);
      const lastNumber =
        await journalVoucherRepository.findLastJvNumberForMonth(
          prefix,
          session,
        );
      const VoucherNumber = getNextReceiptVoucherNumber(
        "JV",
        voucherDate,
        lastNumber,
      );

      created = await journalVoucherRepository.create(
        {
          VoucherType: "JV",
          VoucherNumber,
          VoucherDate: voucherDate,
          Cheque: data.Cheque || "",
          Remarks: data.Remarks || "",
          Ref: data.Ref || "",
          status:
            data.status === undefined && data.Status === undefined
              ? true
              : normalizeStatus(data.status ?? data.Status),
          VoucharData,
          TotalDebit,
          TotalCredit,
          invoiceData,
          createdBy: userId,
        },
        session,
      );

      await applyInvoiceKnockoff({
        invoiceData,
        meta: knockoffMeta(created),
        reverse: false,
        session,
      });

      await writeActivityLog(
        {
          userId,
          action: "create",
          page: "Voucher",
          refNumber: created.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "JV" },
        },
        session,
      );
    });

    return await journalVoucherRepository.findDetailedById(created._id);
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

export const updateJournalVoucherService = async (data, userId) => {
  const { journalVoucherId, ...payload } = data;
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const doc = await journalVoucherRepository.findById(
        journalVoucherId,
        session,
      );
      if (!doc || doc.VoucherType !== "JV") {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.journalVoucherNotFound,
        );
      }
      if (isPosted(doc.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.journalVoucherCannotUpdatePosted,
        );
      }

      const nextDate = normalizeVoucherDate(
        payload.VoucherDate ?? doc.VoucherDate,
      );
      await assertMonthOpen(doc.VoucherDate, userId);
      await assertMonthOpen(nextDate, userId);

      await applyInvoiceKnockoff({
        invoiceData: doc.invoiceData?.length
          ? doc.invoiceData
          : jvKnockoff(doc.VoucharData),
        meta: knockoffMeta(doc),
        reverse: true,
        session,
      });

      const rows = orderJournalVoucherLines(
        await applyTransporterControlAccounts(
          payload.VoucharData ?? doc.VoucharData,
        ),
      );
      const { TotalDebit, TotalCredit } = assertJvBalance(rows);
      const invoiceData = jvKnockoff(rows);

      if (payload.VoucherDate !== undefined) doc.VoucherDate = nextDate;
      if (payload.Cheque !== undefined) doc.Cheque = payload.Cheque;
      if (payload.Remarks !== undefined) doc.Remarks = payload.Remarks;
      if (payload.Ref !== undefined) doc.Ref = payload.Ref;
      if (payload.status !== undefined) {
        doc.status = normalizeStatus(payload.status);
      }
      if (payload.VoucharData !== undefined) doc.VoucharData = rows;
      doc.invoiceData = invoiceData;
      doc.TotalDebit = TotalDebit;
      doc.TotalCredit = TotalCredit;

      await doc.save({ session });

      await applyInvoiceKnockoff({
        invoiceData,
        meta: knockoffMeta(doc),
        reverse: false,
        session,
      });

      await writeActivityLog(
        {
          userId,
          action: "update",
          page: "Voucher",
          refNumber: doc.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "JV" },
        },
        session,
      );

      updatedId = doc._id;
    });

    return await journalVoucherRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

const setJournalVoucherPosted = async ({ journalVoucherId, userId, posted }) => {
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const existing = await journalVoucherRepository.findById(
        journalVoucherId,
        session,
      );
      if (!existing || existing.VoucherType !== "JV") {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.journalVoucherNotFound,
        );
      }
      if (posted && isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.journalVoucherAlreadyPosted,
        );
      }
      if (!posted && !isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.journalVoucherAlreadyUnposted,
        );
      }

      await assertMonthOpen(existing.VoucherDate, userId);

      const updated = await journalVoucherRepository.updateById(
        journalVoucherId,
        { status: posted },
        session,
      );
      await writeActivityLog(
        {
          userId: userId || existing.createdBy,
          action: posted ? "Post" : "Unpost",
          page: "Voucher",
          refNumber: updated?.VoucherNumber || existing.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "JV" },
        },
        session,
      );
      updatedId = updated?._id || existing._id;
    });
    return await journalVoucherRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const postJournalVoucherService = async (data, userId) =>
  setJournalVoucherPosted({
    journalVoucherId: data.journalVoucherId,
    userId,
    posted: true,
  });

export const unpostJournalVoucherService = async (data, userId) =>
  setJournalVoucherPosted({
    journalVoucherId: data.journalVoucherId,
    userId,
    posted: false,
  });

export const journalVoucherListService = async () =>
  journalVoucherRepository.findAll();

export const journalVoucherDetailService = async (journalVoucherId) => {
  const raw = String(journalVoucherId ?? "").trim();
  let doc = await journalVoucherRepository.findDetailedById(raw);
  if (!doc && raw) {
    doc = await journalVoucherRepository.findDetailedByVoucherNumber(raw);
  }
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.journalVoucherNotFound);
  }
  return doc;
};
