import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import {
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../utils/voucherCode.js";
import { BankReceiptRepository } from "./bankReceipt.repository.js";

const bankReceiptRepository = new BankReceiptRepository();

const assertBrBalance = (data) => {
  const mainId = String(data.VoucherMainAccount);
  let mainDebit = 0;
  let totalCredit = 0;
  let nonMain = 0;

  for (const line of data.VoucharData || []) {
    const debit = Number(line.Debit) || 0;
    const credit = Number(line.Credit) || 0;
    if (String(line.Account) === mainId) {
      mainDebit += debit;
    } else {
      nonMain += 1;
      totalCredit += credit;
    }
  }

  if (nonMain < 1 || totalCredit <= 0 || totalCredit !== mainDebit) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.bankReceiptBalanceInvalid,
    );
  }

  return { TotalDebit: mainDebit, TotalCredit: totalCredit };
};

export const createBankReceiptService = async (data, userId) => {
  const { TotalDebit, TotalCredit } = assertBrBalance(data);

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const prefix = getReceiptMonthPrefix("BR", data.VoucherDate);
      const lastNumber =
        await bankReceiptRepository.findLastBrNumberForMonth(prefix, session);
      const VoucherNumber = getNextReceiptVoucherNumber(
        "BR",
        data.VoucherDate,
        lastNumber,
      );
      created = await bankReceiptRepository.create(
        {
          VoucherType: "BR",
          VoucherNumber,
          VoucherDate: data.VoucherDate,
          PaidTo: data.PaidTo || "",
          Type: data.Type || "Online",
          VoucherMainAccount: data.VoucherMainAccount,
          VoucharData: data.VoucharData,
          TotalDebit,
          TotalCredit,
          createdBy: data.createdBy || userId,
        },
        session,
      );
    });
    return await bankReceiptRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.bankReceiptAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateBankReceiptService = async (data) => {
  const { bankReceiptId, ...payload } = data;
  const doc = await bankReceiptRepository.findById(bankReceiptId);
  if (!doc || doc.VoucherType !== "BR") {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.bankReceiptNotFound);
  }

  const next = {
    VoucherMainAccount:
      payload.VoucherMainAccount ?? doc.VoucherMainAccount,
    VoucharData: payload.VoucharData ?? doc.VoucharData,
  };
  const { TotalDebit, TotalCredit } = assertBrBalance(next);

  if (payload.VoucherDate !== undefined) doc.VoucherDate = payload.VoucherDate;
  if (payload.PaidTo !== undefined) doc.PaidTo = payload.PaidTo;
  if (payload.Type !== undefined) doc.Type = payload.Type;
  if (payload.VoucherMainAccount !== undefined) {
    doc.VoucherMainAccount = payload.VoucherMainAccount;
  }
  if (payload.VoucharData !== undefined) doc.VoucharData = payload.VoucharData;
  doc.TotalDebit = TotalDebit;
  doc.TotalCredit = TotalCredit;

  await doc.save();
  return await bankReceiptRepository.findDetailedById(doc._id);
};

export const bankReceiptListService = async () =>
  bankReceiptRepository.findAll();

export const bankReceiptDetailService = async (bankReceiptId) => {
  const doc = await bankReceiptRepository.findDetailedById(bankReceiptId);
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.bankReceiptNotFound);
  }
  return doc;
};
