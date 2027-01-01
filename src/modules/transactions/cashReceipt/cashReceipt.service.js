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
import { applyTransporterControlAccounts } from "../../../utils/applyTransporterControlAccount.js";
import { orderReceiptVoucherLines } from "../../../utils/voucherLineOrder.js";
import { stampSalesInvoiceStoreOnLines } from "../../../utils/salesInvoiceVoucherStore.js";
import UserModel from "../../../model/user.model.js";
import { SalesInvoice } from "../saleInvoice/salesInvoice.model.js";
import { money } from "../../../utils/number.js";
import { CashReceiptRepository } from "./cashReceipt.repository.js";

const cashReceiptRepository = new CashReceiptRepository();

const createdByName = async (userId) => {
  const user = await UserModel.findById(userId).select("firstname").lean();
  return String(user?.firstname || "").trim();
};

/** Realize cash lines carry Shortage. Daily Sales cash = PaymentDetail cash − invoice Shortage. */
const applyInvoiceShortage = async (voucharData, direction, session) => {
  for (const line of voucharData || []) {
    const shortage = money(line?.Shortage);
    if (shortage <= 0) continue;
    const ref = String(line?.Ref || line?.ClientRef2 || line?.Slip || "").trim();
    if (!ref) continue;
    const invoice = await SalesInvoice.findOne({
      $or: [{ SalesFlowRef: ref }, { SalesInvoice: ref }],
    }).session(session ?? null);
    if (!invoice) continue;
    const current = money(invoice.Shortage);
    const next =
      direction === "add" ? money(current + shortage) : money(Math.max(current - shortage, 0));
    await SalesInvoice.updateOne(
      { _id: invoice._id },
      { $set: { Shortage: next } },
      { session },
    );
  }
};

const assertMonthOpen = async (voucherDate, userId) => {
  const closeMonths =
    await cashReceiptRepository.findUserCloseMonths(userId);
  if (isMonthClosed(voucherDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }
};

const accountIdOf = (value) => String(value?._id ?? value ?? "").trim();

/**
 * Receipt: party Credit >= party Debit; main Debit = Credit - Debit (net > 0).
 */
const assertCrBalance = (data) => {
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
    net <= 0 ||
    Math.abs(mainDebit - net) > 0.01 ||
    Math.abs(totalDebit - totalCredit) > 0.01
  ) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.cashReceiptBalanceInvalid,
    );
  }

  return { TotalDebit: totalDebit, TotalCredit: totalCredit };
};

const normalizeStatus = (value) => {
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value == null || value === "") {
    return false;
  }
  const text = String(value).trim().toLowerCase();
  return text === "true" || text === "1" || text === "post";
};

const isPosted = (status) => normalizeStatus(status) === true;

const knockoffMeta = (voucher, createdBy = "") => ({
  VoucherNumber: voucher.VoucherNumber,
  VoucherType: "CR",
  VoucherDate: voucher.VoucherDate,
  createdBy,
});

/** Sale Invoice Payment Realization cash lines always carry Client + invoice Ref + Shortage. */
const isSaleInvoiceRealizeCash = (data, voucharData) => {
  if (data?.fromSaleInvoiceRealization === true) return true;
  return (voucharData || []).some((line) => {
    if (!line?.Client) return false;
    if (!Object.prototype.hasOwnProperty.call(line, "Shortage")) return false;
    const ref = String(line.Ref || line.ClientRef2 || line.Slip || "").trim();
    return Boolean(ref);
  });
};

export const createCashReceiptService = async (data, userId) => {
  await assertMonthOpen(data.VoucherDate, userId);
  const VoucharData = orderReceiptVoucherLines(
    await applyTransporterControlAccounts(data.VoucharData),
    data.VoucherMainAccount,
  );
  const posted = { ...data, VoucharData };
  const { TotalDebit, TotalCredit } = assertCrBalance(posted);
  // knockoff Ref/Slip se VoucharData me aata hai
  const invoiceData = buildKnockoffFromVoucharData(VoucharData);

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      await stampSalesInvoiceStoreOnLines(VoucharData, session);
      const prefix = getReceiptMonthPrefix("CR", data.VoucherDate);
      const lastNumber =
        await cashReceiptRepository.findLastCrNumberForMonth(prefix, session);
      const VoucherNumber = getNextReceiptVoucherNumber(
        "CR",
        data.VoucherDate,
        lastNumber,
      );

      created = await cashReceiptRepository.create(
        {
          VoucherType: "CR",
          VoucherNumber,
          VoucherDate: data.VoucherDate,
          Cheque: data.Cheque || "",
          Remarks: data.Remarks || "",
          PaidFor: data.PaidFor || "",
          Type: data.Type || "Cash",
          status: normalizeStatus(data.status),
          VoucherMainAccount: data.VoucherMainAccount,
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
        meta: knockoffMeta(created, await createdByName(userId)),
        reverse: false,
        writePaymentDetail: isSaleInvoiceRealizeCash(data, VoucharData),
        session,
      });
      await applyInvoiceShortage(VoucharData, "add", session);
      await writeActivityLog(
        {
          userId,
          action: "create",
          page: "Voucher",
          refNumber: created.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "CR" },
        },
        session,
      );
    });

    return await cashReceiptRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.cashReceiptAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateCashReceiptService = async (data, userId) => {
  const { cashReceiptId, ...payload } = data;
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const doc = await cashReceiptRepository.findById(cashReceiptId, session);
      if (!doc || doc.VoucherType !== "CR") {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cashReceiptNotFound);
      }
      if (isPosted(doc.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.cashReceiptCannotUpdatePosted,
        );
      }

      const nextDate = payload.VoucherDate ?? doc.VoucherDate;
      await assertMonthOpen(nextDate, userId);
      await assertMonthOpen(doc.VoucherDate, userId);

      const oldKnockoff = buildKnockoffFromVoucharData(doc.VoucharData);
      await applyInvoiceKnockoff({
        invoiceData: oldKnockoff.length ? oldKnockoff : doc.invoiceData || [],
        meta: knockoffMeta(doc),
        reverse: true,
        session,
      });
      await applyInvoiceShortage(doc.VoucharData, "remove", session);

      const next = {
        VoucherMainAccount:
          payload.VoucherMainAccount ?? doc.VoucherMainAccount,
        VoucharData: orderReceiptVoucherLines(
          await stampSalesInvoiceStoreOnLines(
            await applyTransporterControlAccounts(
              payload.VoucharData ?? doc.VoucharData,
            ),
            session,
          ),
          payload.VoucherMainAccount ?? doc.VoucherMainAccount,
        ),
      };
      const { TotalDebit, TotalCredit } = assertCrBalance(next);
      const invoiceData = buildKnockoffFromVoucharData(next.VoucharData);

      if (payload.VoucherDate !== undefined) doc.VoucherDate = payload.VoucherDate;
      if (payload.Cheque !== undefined) doc.Cheque = payload.Cheque;
      if (payload.Remarks !== undefined) doc.Remarks = payload.Remarks;
      if (payload.PaidFor !== undefined) doc.PaidFor = payload.PaidFor;
      if (payload.Type !== undefined) doc.Type = payload.Type;
      if (payload.status !== undefined) {
        doc.status = normalizeStatus(payload.status);
      }
      if (payload.VoucherMainAccount !== undefined) {
        doc.VoucherMainAccount = payload.VoucherMainAccount;
      }
      if (payload.VoucharData !== undefined) doc.VoucharData = next.VoucharData;
      doc.invoiceData = invoiceData;
      doc.TotalDebit = TotalDebit;
      doc.TotalCredit = TotalCredit;

      await doc.save({ session });

      await applyInvoiceKnockoff({
        invoiceData,
        meta: knockoffMeta(doc, await createdByName(userId)),
        reverse: false,
        session,
      });
      await applyInvoiceShortage(doc.VoucharData, "add", session);
      await writeActivityLog(
        {
          userId,
          action: "update",
          page: "Voucher",
          refNumber: doc.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "CR" },
        },
        session,
      );

      updatedId = doc._id;
    });

    return await cashReceiptRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteCashReceiptService = async (data, userId) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const existing = await cashReceiptRepository.findById(
        data.cashReceiptId,
        session,
      );
      if (!existing || existing.VoucherType !== "CR") {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cashReceiptNotFound);
      }
      if (isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.cashReceiptCannotDeletePosted,
        );
      }

      await assertMonthOpen(existing.VoucherDate, userId);

      const oldKnockoff = buildKnockoffFromVoucharData(existing.VoucharData);
      await applyInvoiceKnockoff({
        invoiceData: oldKnockoff.length
          ? oldKnockoff
          : existing.invoiceData || [],
        meta: knockoffMeta(existing),
        reverse: true,
        session,
      });
      await applyInvoiceShortage(existing.VoucharData, "remove", session);

      await writeActivityLog(
        {
          userId,
          action: "delete",
          page: "Voucher",
          refNumber: existing.VoucherNumber,
          responseStatus: 200,
          payload: { VoucherType: "CR" },
        },
        session,
      );
      await cashReceiptRepository.deleteById(existing._id, session);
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

const setCashReceiptPosted = async ({ cashReceiptId, userId, posted }) => {
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const existing = await cashReceiptRepository.findById(
        cashReceiptId,
        session,
      );
      if (!existing || existing.VoucherType !== "CR") {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cashReceiptNotFound);
      }
      if (posted && isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.cashReceiptAlreadyPosted,
        );
      }
      if (!posted && !isPosted(existing.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.cashReceiptAlreadyUnposted,
        );
      }

      await assertMonthOpen(existing.VoucherDate, userId);

      const updated = await cashReceiptRepository.updateById(
        cashReceiptId,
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
          payload: { VoucherType: "CR" },
        },
        session,
      );
      updatedId = updated?._id || existing._id;
    });
    return await cashReceiptRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const postCashReceiptService = async (data, userId) =>
  setCashReceiptPosted({
    cashReceiptId: data.cashReceiptId,
    userId,
    posted: true,
  });

export const unpostCashReceiptService = async (data, userId) =>
  setCashReceiptPosted({
    cashReceiptId: data.cashReceiptId,
    userId,
    posted: false,
  });

export const cashReceiptListService = async (query = {}) => {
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
    return await cashReceiptRepository.findAll();
  }

  return await cashReceiptRepository.findPage({
    page: pageRaw,
    limit: limitRaw,
    search: query.search,
  });
};

export const cashReceiptDetailService = async (cashReceiptId) => {
  const raw = String(cashReceiptId ?? "").trim();
  let doc = await cashReceiptRepository.findDetailedById(raw);
  if (!doc && raw) {
    doc = await cashReceiptRepository.findDetailedByVoucherNumber(raw);
  }
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cashReceiptNotFound);
  }
  return doc;
};
