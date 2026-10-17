import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import {
  getBankPaymentMonthPrefix,
  getNextBankPaymentVoucherNumber,
} from "../../../utils/voucherCode.js";
import { BankPaymentRepository } from "./bankPayment.repository.js";

const bankPaymentRepository = new BankPaymentRepository();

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
  VoucherType: "BP",
  VoucherNumber: voucherNumber,
  VoucherDate: data.VoucherDate,
  PaidTo: data.PaidTo || "",
  PaidFor: data.PaidFor || "",
  VoucherMainAccount: data.VoucherMainAccount
    ? String(data.VoucherMainAccount)
    : "",
  VoucharData: data.VoucharData,
  TotalDebit: toAmountString(data.TotalDebit),
  TotalCredit: toAmountString(data.TotalCredit),
  ChequeNumber: data.ChequeNumber || "",
  ChequeBook: data.ChequeBook || "",
  Remarks: data.Remarks || "",
  status: normalizeStatus(data),
  createdBy: userId,
});

export const createBankPaymentService = async (data, userId) => {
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
        data,
        userId,
        voucherNumber: VoucherNumber,
      });
      created = await bankPaymentRepository.create(doc, session);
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

      const updated = await bankPaymentRepository.updateById(
        bankPaymentId,
        {
          VoucherDate: payload.VoucherDate,
          PaidTo: payload.PaidTo || "",
          PaidFor: payload.PaidFor || "",
          VoucherMainAccount: payload.VoucherMainAccount
            ? String(payload.VoucherMainAccount)
            : "",
          VoucharData: payload.VoucharData,
          TotalDebit: toAmountString(payload.TotalDebit),
          TotalCredit: toAmountString(payload.TotalCredit),
          ChequeNumber: payload.ChequeNumber || "",
          ChequeBook: payload.ChequeBook || "",
          Remarks: payload.Remarks || "",
          status: normalizeStatus(payload),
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

export const deleteBankPaymentService = async (data) => {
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

export const bankPaymentListService = async () =>
  bankPaymentRepository.findAll();

export const bankPaymentDetailService = async (bankPaymentId) => {
  const doc = await bankPaymentRepository.findDetailedById(bankPaymentId);
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.bankPaymentNotFound);
  }
  return doc;
};
