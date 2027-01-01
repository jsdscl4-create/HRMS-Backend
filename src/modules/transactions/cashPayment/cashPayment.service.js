import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { writeActivityLog } from "../../../utils/activityLog.js";
import {
  getCashPaymentMonthPrefix,
  getNextCashPaymentVoucherNumber,
} from "../../../utils/voucherCode.js";
import { applyTransporterControlAccounts } from "../../../utils/applyTransporterControlAccount.js";
import { orderPaymentVoucherLines } from "../../../utils/voucherLineOrder.js";
import { CashPaymentRepository } from "./cashPayment.repository.js";

const cashPaymentRepository = new CashPaymentRepository();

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

/**
 * Payment: party Debit >= party Credit; main Credit = Debit - Credit (net > 0).
 */
const assertCpBalance = (data) => {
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
      labels.cashPaymentBalanceInvalid,
    );
  }

  return { TotalDebit: totalDebit, TotalCredit: totalCredit };
};

const buildVoucherDoc = ({ data, userId, voucherNumber, TotalDebit, TotalCredit }) => ({
  VoucherType: "CP",
  VoucherNumber: voucherNumber,
  VoucherDate: data.VoucherDate,
  Ref: data.Ref || "",
  PaidTo: data.PaidTo || "",
  PaidFor: data.PaidFor || "",
  VoucherMainAccount: data.VoucherMainAccount
    ? String(data.VoucherMainAccount)
    : "",
  VoucharData: data.VoucharData,
  TotalDebit: toAmountString(TotalDebit),
  TotalCredit: toAmountString(TotalCredit),
  Remarks: data.Remarks || "",
  status: normalizeStatus(data),
  createdBy: userId,
});

export const createCashPaymentService = async (data, userId) => {
  const VoucharData = orderPaymentVoucherLines(
    await applyTransporterControlAccounts(data.VoucharData),
    data.VoucherMainAccount,
  );
  const posted = { ...data, VoucharData };
  const { TotalDebit, TotalCredit } = assertCpBalance(posted);
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const prefix = getCashPaymentMonthPrefix(data.VoucherDate);
      const lastNumber =
        await cashPaymentRepository.findLastCpNumberForMonth(prefix, session);
      const VoucherNumber = getNextCashPaymentVoucherNumber(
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
      created = await cashPaymentRepository.create(doc, session);
      await writeActivityLog(
        {
          userId,
          action: "create",
          page: "Voucher",
          refNumber: created.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "CP" },
        },
        session,
      );
    });

    return await cashPaymentRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.cashPaymentAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateCashPaymentService = async (data, userId) => {
  const { cashPaymentId, ...payload } = data;
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const existing = await cashPaymentRepository.findById(
        cashPaymentId,
        session,
      );
      if (!existing || existing.VoucherType !== "CP") {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cashPaymentNotFound);
      }
      if (isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.cashPaymentCannotUpdatePosted,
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
      const { TotalDebit, TotalCredit } = assertCpBalance(next);

      const updated = await cashPaymentRepository.updateById(
        cashPaymentId,
        {
          VoucherDate: payload.VoucherDate,
          Ref: payload.Ref || "",
          PaidTo: payload.PaidTo || "",
          PaidFor: payload.PaidFor || "",
          VoucherMainAccount: payload.VoucherMainAccount
            ? String(payload.VoucherMainAccount)
            : "",
          VoucharData: next.VoucharData,
          TotalDebit: toAmountString(TotalDebit),
          TotalCredit: toAmountString(TotalCredit),
          Remarks: payload.Remarks || "",
          status: normalizeStatus(payload),
        },
        session,
      );
      await writeActivityLog(
        {
          userId: userId || existing.createdBy,
          action: "update",
          page: "Voucher",
          refNumber: updated.VoucherNumber || existing.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "CP" },
        },
        session,
      );
      updatedId = updated._id;
    });

    return await cashPaymentRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteCashPaymentService = async (data, userId) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const existing = await cashPaymentRepository.findById(
        data.cashPaymentId,
        session,
      );
      if (!existing || existing.VoucherType !== "CP") {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cashPaymentNotFound);
      }
      if (isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.cashPaymentCannotDeletePosted,
        );
      }

      await writeActivityLog(
        {
          userId: userId || existing.createdBy,
          action: "delete",
          page: "Voucher",
          refNumber: existing.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "CP" },
        },
        session,
      );
      await cashPaymentRepository.deleteById(existing._id, session);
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

const setCashPaymentPosted = async ({ cashPaymentId, userId, posted }) => {
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const existing = await cashPaymentRepository.findById(
        cashPaymentId,
        session,
      );
      if (!existing || existing.VoucherType !== "CP") {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cashPaymentNotFound);
      }
      if (posted && isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.cashPaymentAlreadyPosted,
        );
      }
      if (!posted && !isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.cashPaymentAlreadyUnposted,
        );
      }

      const updated = await cashPaymentRepository.updateById(
        cashPaymentId,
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
          payload: { VoucherType: "CP" },
        },
        session,
      );
      updatedId = updated?._id || existing._id;
    });
    return await cashPaymentRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const postCashPaymentService = async (data, userId) =>
  setCashPaymentPosted({
    cashPaymentId: data.cashPaymentId,
    userId,
    posted: true,
  });

export const unpostCashPaymentService = async (data, userId) =>
  setCashPaymentPosted({
    cashPaymentId: data.cashPaymentId,
    userId,
    posted: false,
  });

export const cashPaymentListService = async (query = {}) => {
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
    return await cashPaymentRepository.findAll();
  }

  return await cashPaymentRepository.findPage({
    page: pageRaw,
    limit: limitRaw,
    search: query.search,
  });
};

export const cashPaymentDetailService = async (cashPaymentId) => {
  const raw = String(cashPaymentId ?? "").trim();
  let doc = await cashPaymentRepository.findDetailedById(raw);
  if (!doc && raw) {
    doc = await cashPaymentRepository.findDetailedByVoucherNumber(raw);
  }
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cashPaymentNotFound);
  }
  return doc;
};
