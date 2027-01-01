import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { writeActivityLog } from "../../../utils/activityLog.js";
import { applyPartyControlAccounts } from "../../../utils/applyPartyControlAccounts.js";
import { stampSalesInvoiceStoreOnLines } from "../../../utils/salesInvoiceVoucherStore.js";
import {
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../utils/voucherCode.js";
import { orderReceiptVoucherLines } from "../../../utils/voucherLineOrder.js";
import { BankReceiptRepository } from "./bankReceipt.repository.js";

const bankReceiptRepository = new BankReceiptRepository();

const accountIdOf = (value) => String(value?._id ?? value ?? "").trim();

/**
 * Receipt: party Credit >= party Debit; main Debit = Credit - Debit (net >= 0).
 * Equal Debit and Credit still posts a main-account Debit 0 line.
 */
const assertBrBalance = (data) => {
  const mainId = accountIdOf(data.VoucherMainAccount);
  let totalDebit = 0;
  let totalCredit = 0;
  let mainDebit = 0;
  let partyDebit = 0;
  let partyCredit = 0;

  for (const line of data.VoucharData || []) {
    const debit = Number(line.Debit) || 0;
    const credit = Number(line.Credit) || 0;
    const accountId = accountIdOf(line.Account);
    totalDebit += debit;
    totalCredit += credit;
    if (mainId && accountId === mainId) {
      mainDebit += debit;
    } else {
      partyDebit += debit;
      partyCredit += credit;
    }
  }

  const net = Number((partyCredit - partyDebit).toFixed(2));
  if (
    partyCredit <= 0 ||
    net < 0 ||
    Math.abs(mainDebit - net) > 0.01 ||
    Math.abs(totalDebit - totalCredit) > 0.01
  ) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.bankReceiptBalanceInvalid,
    );
  }

  return { TotalDebit: totalDebit, TotalCredit: totalCredit };
};

const isPosted = (status) => {
  if (status === true || status === 1) return true;
  const value = String(status ?? "").trim().toLowerCase();
  return value === "post" || value === "true" || value === "1";
};

const writeBankReceipt = async (data, userId, VoucharData, totals, session) => {
  await stampSalesInvoiceStoreOnLines(VoucharData, session);
  const prefix = getReceiptMonthPrefix("BR", data.VoucherDate);
  const lastNumber = await bankReceiptRepository.findLastBrNumberForMonth(
    prefix,
    session,
  );
  const VoucherNumber = getNextReceiptVoucherNumber(
    "BR",
    data.VoucherDate,
    lastNumber,
  );
  const created = await bankReceiptRepository.create(
    {
      VoucherType: "BR",
      VoucherNumber,
      VoucherDate: data.VoucherDate,
      PaidTo: data.PaidTo || "",
      Type: data.Type || "Online",
      // Bank Receipt saves as posted (same as Cash Receipt create).
      status: true,
      VoucherMainAccount: data.VoucherMainAccount,
      VoucharData,
      TotalDebit: totals.TotalDebit,
      TotalCredit: totals.TotalCredit,
      createdBy: data.createdBy || userId,
    },
    session,
  );
  await writeActivityLog(
    {
      userId,
      action: "create",
      page: "Voucher",
      refNumber: created.VoucherNumber,
      responseStatus: 200,
      payload: { VoucherType: "BR" },
    },
    session,
  );
  return created;
};

export const createBankReceiptService = async (data, userId, session) => {
  const VoucharData = orderReceiptVoucherLines(
    await applyPartyControlAccounts(data.VoucharData),
    data.VoucherMainAccount,
  );
  const posted = { ...data, VoucharData };
  const totals = assertBrBalance(posted);

  // Caller owns the session (payment-receipt accept shares one transaction).
  if (session) {
    try {
      return await writeBankReceipt(data, userId, VoucharData, totals, session);
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error.code === 11000) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          labels.bankReceiptAlreadyExists,
        );
      }
      throw error;
    }
  }

  const ownSession = await mongoose.startSession();
  try {
    let created;
    await ownSession.withTransaction(async () => {
      created = await writeBankReceipt(
        data,
        userId,
        VoucharData,
        totals,
        ownSession,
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
    ownSession.endSession();
  }
};

export const updateBankReceiptService = async (data, userId) => {
  const { bankReceiptId, ...payload } = data;
  const doc = await bankReceiptRepository.findById(bankReceiptId);
  if (!doc || doc.VoucherType !== "BR") {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.bankReceiptNotFound);
  }
  if (isPosted(doc.status)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.bankReceiptCannotUpdatePosted,
    );
  }

  const next = {
    VoucherMainAccount:
      payload.VoucherMainAccount ?? doc.VoucherMainAccount,
    VoucharData: orderReceiptVoucherLines(
      await stampSalesInvoiceStoreOnLines(
        await applyPartyControlAccounts(payload.VoucharData ?? doc.VoucharData),
      ),
      payload.VoucherMainAccount ?? doc.VoucherMainAccount,
    ),
  };
  const { TotalDebit, TotalCredit } = assertBrBalance(next);

  if (payload.VoucherDate !== undefined) doc.VoucherDate = payload.VoucherDate;
  if (payload.PaidTo !== undefined) doc.PaidTo = payload.PaidTo;
  if (payload.Type !== undefined) doc.Type = payload.Type;
  if (payload.VoucherMainAccount !== undefined) {
    doc.VoucherMainAccount = payload.VoucherMainAccount;
  }
  if (payload.VoucharData !== undefined) doc.VoucharData = next.VoucharData;
  doc.TotalDebit = TotalDebit;
  doc.TotalCredit = TotalCredit;

  await doc.save();
  await writeActivityLog({
    userId: userId || doc.createdBy,
    action: "update",
    page: "Voucher",
    refNumber: doc.VoucherNumber,
    responseStatus: 200,
    payload: { VoucherType: "BR" },
  });
  return await bankReceiptRepository.findDetailedById(doc._id);
};

const setBankReceiptPosted = async ({ bankReceiptId, userId, posted }) => {
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const existing = await bankReceiptRepository.findById(
        bankReceiptId,
        session,
      );
      if (!existing || existing.VoucherType !== "BR") {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.bankReceiptNotFound);
      }
      if (posted && isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.bankReceiptAlreadyPosted,
        );
      }
      if (!posted && !isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.bankReceiptAlreadyUnposted,
        );
      }

      const updated = await bankReceiptRepository.updateById(
        bankReceiptId,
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
          payload: { VoucherType: "BR" },
        },
        session,
      );
      updatedId = updated?._id || existing._id;
    });
    return await bankReceiptRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const postBankReceiptService = async (data, userId) =>
  setBankReceiptPosted({
    bankReceiptId: data.bankReceiptId,
    userId,
    posted: true,
  });

export const unpostBankReceiptService = async (data, userId) =>
  setBankReceiptPosted({
    bankReceiptId: data.bankReceiptId,
    userId,
    posted: false,
  });

export const bankReceiptListService = async (query = {}) => {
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
    return await bankReceiptRepository.findAll();
  }

  return await bankReceiptRepository.findPage({
    page: pageRaw,
    limit: limitRaw,
    search: query.search,
  });
};

export const bankReceiptDetailService = async (bankReceiptId) => {
  const raw = String(bankReceiptId ?? "").trim();
  let doc = await bankReceiptRepository.findDetailedById(raw);
  if (!doc && raw) {
    doc = await bankReceiptRepository.findDetailedByVoucherNumber(raw);
  }
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.bankReceiptNotFound);
  }
  return doc;
};
