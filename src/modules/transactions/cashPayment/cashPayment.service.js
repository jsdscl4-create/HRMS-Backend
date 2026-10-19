import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import {
  getCashPaymentMonthPrefix,
  getNextCashPaymentVoucherNumber,
} from "../../../utils/voucherCode.js";
import { CashPaymentRepository } from "./cashPayment.repository.js";

const cashPaymentRepository = new CashPaymentRepository();

const isPosted = (status) => {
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

const buildVoucherDoc = ({ data, userId, voucherNumber }) => ({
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
  TotalDebit: toAmountString(data.TotalDebit),
  TotalCredit: toAmountString(data.TotalCredit),
  Remarks: data.Remarks || "",
  status: normalizeStatus(data),
  createdBy: userId,
});

export const createCashPaymentService = async (data, userId) => {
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
        data,
        userId,
        voucherNumber: VoucherNumber,
      });
      created = await cashPaymentRepository.create(doc, session);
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

export const updateCashPaymentService = async (data) => {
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
          VoucharData: payload.VoucharData,
          TotalDebit: toAmountString(payload.TotalDebit),
          TotalCredit: toAmountString(payload.TotalCredit),
          Remarks: payload.Remarks || "",
          status: normalizeStatus(payload),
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

export const deleteCashPaymentService = async (data) => {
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

export const cashPaymentListService = async () =>
  cashPaymentRepository.findAll();

export const cashPaymentDetailService = async (cashPaymentId) => {
  const doc = await cashPaymentRepository.findDetailedById(cashPaymentId);
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cashPaymentNotFound);
  }
  return doc;
};
