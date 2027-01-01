import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import {
  applyChqBookChequeStatus,
  CHEQUE_STATUS_UNUSED,
  CHEQUE_STATUS_USED,
} from "../../setups/accountSetups/chqBook/chqBook.service.js";
import { writeActivityLog } from "../../../utils/activityLog.js";
import {
  getBankPaymentMonthPrefix,
  getNextBankPaymentVoucherNumber,
} from "../../../utils/voucherCode.js";
import { applyTransporterControlAccounts } from "../../../utils/applyTransporterControlAccount.js";
import { orderPaymentVoucherLines } from "../../../utils/voucherLineOrder.js";
import { BankPaymentRepository } from "./bankPayment.repository.js";

const bankPaymentRepository = new BankPaymentRepository();

const isPosted = (status) => {
  if (status === true || status === 1) return true;
  const value = String(status ?? "").trim().toLowerCase();
  return value === "post" || value === "true" || value === "1";
};

const normalizeStatus = (data) => {
  const raw = data.status ?? data.Status;
  if (raw === undefined || raw === null || raw === "") return "Unpost";
  return isPosted(raw) ? "Post" : "Unpost";
};

const toAmountString = (value) => {
  if (value === undefined || value === null || value === "") return "0";
  return String(value);
};

const accountIdOf = (value) => String(value?._id ?? value ?? "").trim();

const chequeRefOf = (data) => {
  const chqBookId = String(data?.ChequeBook ?? "").trim();
  const chequeNumber = String(data?.ChequeNumber ?? "").trim();
  if (!chqBookId || !chequeNumber) return null;
  return { chqBookId, chequeNumber };
};

const sameChequeRef = (left, right) =>
  Boolean(
    left &&
      right &&
      left.chqBookId === right.chqBookId &&
      left.chequeNumber === right.chequeNumber,
  );

const claimCheque = async ({ cheque, userId, session }) => {
  if (!cheque) return;
  await applyChqBookChequeStatus({
    chqBookId: cheque.chqBookId,
    chqNumber: [cheque.chequeNumber],
    Status: CHEQUE_STATUS_USED,
    userId,
    session,
    requireUnused: true,
  });
};

const releaseCheque = async ({ cheque, userId, session }) => {
  if (!cheque) return;
  try {
    await applyChqBookChequeStatus({
      chqBookId: cheque.chqBookId,
      chqNumber: [cheque.chequeNumber],
      Status: CHEQUE_STATUS_UNUSED,
      userId,
      session,
      requireUnused: false,
    });
  } catch (error) {
    if (
      error instanceof AppError &&
      error.statusCode === HTTP_STATUS.NOT_FOUND
    ) {
      return;
    }
    throw error;
  }
};

/**
 * Payment: party Debit >= party Credit; main Credit = Debit - Credit (net > 0).
 */
const assertBpBalance = (data) => {
  const mainId = accountIdOf(data.VoucherMainAccount);
  let totalDebit = 0;
  let totalCredit = 0;
  let mainCredit = 0;
  let partyDebit = 0;
  let partyCredit = 0;

  for (const line of data.VoucharData || []) {
    const debit = Number(line.Debit) || 0;
    const credit = Number(line.Credit) || 0;
    const accountId = accountIdOf(line.Account);
    totalDebit += debit;
    totalCredit += credit;
    if (mainId && accountId === mainId) {
      mainCredit += credit;
    } else {
      partyDebit += debit;
      partyCredit += credit;
    }
  }

  const net = Number((partyDebit - partyCredit).toFixed(2));
  if (
    partyDebit <= 0 ||
    net <= 0 ||
    Math.abs(mainCredit - net) > 0.01 ||
    Math.abs(totalDebit - totalCredit) > 0.01
  ) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.bankPaymentBalanceInvalid,
    );
  }

  return { TotalDebit: totalDebit, TotalCredit: totalCredit };
};

const buildVoucherDoc = ({ data, userId, voucherNumber, TotalDebit, TotalCredit }) => ({
  VoucherType: "BP",
  VoucherNumber: voucherNumber,
  VoucherDate: data.VoucherDate,
  PaidTo: data.PaidTo || "",
  PaidFor: data.PaidFor || "",
  VoucherMainAccount: data.VoucherMainAccount
    ? String(data.VoucherMainAccount)
    : "",
  VoucharData: data.VoucharData,
  TotalDebit: toAmountString(TotalDebit),
  TotalCredit: toAmountString(TotalCredit),
  ChequeNumber: data.ChequeNumber || "",
  ChequeBook: data.ChequeBook || "",
  Remarks: data.Remarks || "",
  status: normalizeStatus(data),
  createdBy: userId,
});

export const createBankPaymentService = async (data, userId) => {
  const VoucharData = orderPaymentVoucherLines(
    await applyTransporterControlAccounts(data.VoucharData),
    data.VoucherMainAccount,
  );
  const posted = { ...data, VoucharData };
  const { TotalDebit, TotalCredit } = assertBpBalance(posted);
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const prefix = getBankPaymentMonthPrefix(data.VoucherDate);
      const lastNumber =
        await bankPaymentRepository.findLastBpNumberForMonth(prefix, session);
      const VoucherNumber = getNextBankPaymentVoucherNumber(
        data.VoucherDate,
        lastNumber,
      );
      const doc = buildVoucherDoc({
        data: posted,
        userId,
        voucherNumber: VoucherNumber,
        TotalDebit,
        TotalCredit,
      });
      created = await bankPaymentRepository.create(doc, session);
      await claimCheque({
        cheque: chequeRefOf(data),
        userId,
        session,
      });
      await writeActivityLog(
        {
          userId,
          action: "create",
          page: "Voucher",
          refNumber: created.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "BP" },
        },
        session,
      );
    });

    return await bankPaymentRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.bankPaymentAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateBankPaymentService = async (data, userId) => {
  const { bankPaymentId, ...payload } = data;
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const existing = await bankPaymentRepository.findById(
        bankPaymentId,
        session,
      );
      if (!existing || existing.VoucherType !== "BP") {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.bankPaymentNotFound);
      }
      if (isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.bankPaymentCannotUpdatePosted,
        );
      }

      const next = {
        VoucherMainAccount:
          payload.VoucherMainAccount ?? existing.VoucherMainAccount,
        VoucharData: orderPaymentVoucherLines(
          await applyTransporterControlAccounts(
            payload.VoucharData ?? existing.VoucharData,
          ),
          payload.VoucherMainAccount ?? existing.VoucherMainAccount,
        ),
      };
      const { TotalDebit, TotalCredit } = assertBpBalance(next);

      const previousCheque = chequeRefOf(existing);
      const nextCheque = chequeRefOf(payload);
      if (!sameChequeRef(previousCheque, nextCheque)) {
        await releaseCheque({
          cheque: previousCheque,
          userId,
          session,
        });
        await claimCheque({
          cheque: nextCheque,
          userId,
          session,
        });
      }

      const updated = await bankPaymentRepository.updateById(
        bankPaymentId,
        {
          VoucherDate: payload.VoucherDate,
          PaidTo: payload.PaidTo || "",
          PaidFor: payload.PaidFor || "",
          VoucherMainAccount: payload.VoucherMainAccount
            ? String(payload.VoucherMainAccount)
            : "",
          VoucharData: next.VoucharData,
          TotalDebit: toAmountString(TotalDebit),
          TotalCredit: toAmountString(TotalCredit),
          ChequeNumber: payload.ChequeNumber || "",
          ChequeBook: payload.ChequeBook || "",
          Remarks: payload.Remarks || "",
          status: normalizeStatus(payload),
        },
        session,
      );
      await writeActivityLog(
        {
          userId,
          action: "update",
          page: "Voucher",
          refNumber: updated.VoucherNumber || existing.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "BP" },
        },
        session,
      );
      updatedId = updated._id;
    });

    return await bankPaymentRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteBankPaymentService = async (data, userId) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const existing = await bankPaymentRepository.findById(
        data.bankPaymentId,
        session,
      );
      if (!existing || existing.VoucherType !== "BP") {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.bankPaymentNotFound);
      }
      if (isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.bankPaymentCannotDeletePosted,
        );
      }

      await releaseCheque({
        cheque: chequeRefOf(existing),
        userId,
        session,
      });
      await writeActivityLog(
        {
          userId,
          action: "delete",
          page: "Voucher",
          refNumber: existing.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "BP" },
        },
        session,
      );
      await bankPaymentRepository.deleteById(existing._id, session);
      deletedId = existing._id;
    });

    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

const setBankPaymentPosted = async ({
  bankPaymentId,
  userId,
  posted,
}) => {
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const existing = await bankPaymentRepository.findById(
        bankPaymentId,
        session,
      );
      if (!existing || existing.VoucherType !== "BP") {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.bankPaymentNotFound);
      }
      if (posted && isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.bankPaymentAlreadyPosted,
        );
      }
      if (!posted && !isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.bankPaymentAlreadyUnposted,
        );
      }

      const updated = await bankPaymentRepository.updateById(
        bankPaymentId,
        { status: posted },
        session,
      );
      await writeActivityLog(
        {
          userId,
          action: posted ? "Post" : "Unpost",
          page: "Voucher",
          refNumber: updated?.VoucherNumber || existing.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "BP" },
        },
        session,
      );
      updatedId = updated?._id || existing._id;
    });
    return await bankPaymentRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const postBankPaymentService = async (data, userId) =>
  setBankPaymentPosted({
    bankPaymentId: data.bankPaymentId,
    userId,
    posted: true,
  });

export const unpostBankPaymentService = async (data, userId) =>
  setBankPaymentPosted({
    bankPaymentId: data.bankPaymentId,
    userId,
    posted: false,
  });

export const bankPaymentListService = async (query = {}) => {
  const pageRaw = query.page;
  const limitRaw = query.limit;
  const hasPaging =
    pageRaw !== undefined &&
    pageRaw !== null &&
    String(pageRaw).trim() !== "" &&
    limitRaw !== undefined &&
    limitRaw !== null &&
    String(limitRaw).trim() !== "";

  if (!hasPaging) {
    return await bankPaymentRepository.findAll();
  }

  return await bankPaymentRepository.findPage({
    page: pageRaw,
    limit: limitRaw,
    search: query.search,
  });
};

export const bankPaymentDetailService = async (bankPaymentId) => {
  const raw = String(bankPaymentId ?? "").trim();
  let doc = await bankPaymentRepository.findDetailedById(raw);
  if (!doc && raw) {
    doc = await bankPaymentRepository.findDetailedByVoucherNumber(raw);
  }
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.bankPaymentNotFound);
  }
  return doc;
};
