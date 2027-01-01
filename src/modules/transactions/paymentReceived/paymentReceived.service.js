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
import { applyPartyControlAccounts } from "../../../utils/applyPartyControlAccounts.js";
import { stampSalesInvoiceStoreOnLines } from "../../../utils/salesInvoiceVoucherStore.js";
import { PaymentReceivedRepository } from "./paymentReceived.repository.js";
import { ChartOfAccount } from "../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { Administrative } from "../../setups/accountSetups/administrative/administrative.model.js";
import { createBankReceiptService } from "../bankReceipt/bankReceipt.service.js";
import { idHex as idOf } from "../../../utils/objectId.js";

const paymentReceivedRepository = new PaymentReceivedRepository();

/** JS-ERP receipt numbers are 6-digit sequences: 010502 → 010503. */
const nextReceiptNumber = (lastNumber) =>
  String((Number(String(lastNumber ?? "").replace(/\D/g, "")) || 0) + 1).padStart(
    6,
    "0",
  );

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

const paymentReceivedStatusKey = (status) =>
  String(status ?? "")
    .trim()
    .toLowerCase();

const isPaymentReceivedPosted = (status) => {
  if (status === true || status === 1) return true;
  const value = paymentReceivedStatusKey(status);
  return (
    value === "accepted" ||
    value === "true" ||
    value === "1" ||
    value === "post"
  );
};

const isPaymentReceivedRejected = (status) => {
  const value = paymentReceivedStatusKey(status);
  return value === "rejected" || value === "reject";
};

const isPaymentReceivedOpen = (status) =>
  !isPaymentReceivedPosted(status) && !isPaymentReceivedRejected(status);

const assertBankMainAccount = async (accountId) => {
  const id = String(idOf(accountId) || accountId || "").trim();
  const admin = await Administrative.findOne({}).select("bankAccountSeries").lean();
  const series = String(admin?.bankAccountSeries || "10202").trim();
  const account = id
    ? await ChartOfAccount.findById(id)
        .select("AccountCode Stage softDelete isActive")
        .lean()
    : null;
  const code = String(account?.AccountCode || "").trim();
  const bank =
    account &&
    account.softDelete !== true &&
    account.isActive !== false &&
    String(account.Stage) === "4" &&
    series &&
    code.startsWith(series) &&
    code !== series;
  if (!bank) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.paymentReceivedBankAccountRequired,
    );
  }
};

/**
 * BR lines: debit the bank for the receipt total; credit each party ReciptData row.
 * Minus Debit is treated as 0 so the Credit amount hits the selected debit account.
 */
const bankReceiptLinesFromReceipt = (doc, narration = "") => {
  const mainId = String(idOf(doc.ReciptMainAccount) || doc.ReciptMainAccount || "").trim();
  const rows = Array.isArray(doc.ReciptData) ? doc.ReciptData : [];
  const party = rows.filter((line) => {
    const accountId = String(idOf(line.Account) || line.Account || "").trim();
    const debit = Number(line.Debit) || 0;
    const credit = Number(line.Credit) || 0;
    if (accountId && accountId === mainId && debit >= 0 && credit === 0) {
      return false;
    }
    return debit !== 0 || credit > 0;
  });

  let partyDebit = 0;
  let partyCredit = 0;
  const creditLines = [];
  party.forEach((line) => {
    const rawDebit = Number(line.Debit) || 0;
    const debit = rawDebit < 0 ? 0 : rawDebit;
    const credit = Number(line.Credit) || 0;
    if (debit <= 0 && credit <= 0) return;
    partyDebit += debit;
    partyCredit += credit;
    creditLines.push({
      id: creditLines.length + 2,
      Account: idOf(line.Account) || line.Account,
      Client: idOf(line.Client) || undefined,
      store: idOf(line.store) || undefined,
      Debit: debit,
      Credit: credit,
      Ref: line.Ref || "",
      ClientRef2: line.ClientRef2 || "",
      Narration: narration || line.Narration || "",
    });
  });

  const total = Number((partyCredit - partyDebit).toFixed(2));
  const store = creditLines.find((line) => line.store)?.store;
  return [
    {
      id: 1,
      Account: mainId,
      Debit: total,
      Credit: 0,
      store,
      Ref: "",
      ClientRef2: "",
      Narration: narration || "",
    },
    ...creditLines,
  ];
};

/** Main debit account gets Credit - Debit; equal totals still store Debit 0. */
const withMainDebitLine = (reciptData, mainAccount) => {
  const mainId = String(idOf(mainAccount) || mainAccount || "").trim();
  const rows = Array.isArray(reciptData) ? reciptData : [];
  const party = rows.filter((line) => {
    const accountId = String(idOf(line.Account) || line.Account || "").trim();
    const credit = Number(line.Credit) || 0;
    const client = idOf(line.Client);
    if (mainId && accountId === mainId && !client && credit === 0) {
      return false;
    }
    return true;
  });
  let partyDebit = 0;
  let partyCredit = 0;
  for (const line of party) {
    partyDebit += Number(line.Debit) || 0;
    partyCredit += Number(line.Credit) || 0;
  }
  const net = Number((partyCredit - partyDebit).toFixed(2));
  if (!mainId || net < 0) return party;
  const store = party.find((line) => line.store)?.store;
  return [
    {
      Account: mainId,
      Debit: net,
      Credit: 0,
      store,
      Ref: "",
      ClientRef2: "",
      Narration: "",
    },
    ...party,
  ];
};

export const createPaymentReceivedService = async (data, userId) => {
  await assertMonthOpen(data.ReciptDate, userId);
  await assertBankMainAccount(data.ReciptMainAccount);

  const ReciptData = withMainDebitLine(
    await applyPartyControlAccounts(data.ReciptData),
    data.ReciptMainAccount,
  );
  const isAdvance = isAdvanceReceipt(ReciptData);
  const knockoffRows = isAdvance
    ? []
    : buildKnockoffFromVoucharData(ReciptData);

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      await stampSalesInvoiceStoreOnLines(ReciptData, session);
      const lastNumber =
        await paymentReceivedRepository.findLastReciptNumber(session);
      const ReciptNumber = nextReceiptNumber(lastNumber);

      created = await paymentReceivedRepository.create(
        {
          Ref: data.Ref || "",
          ReciptNumber,
          ReciptDate: data.ReciptDate,
          PaidTo: data.PaidTo || "",
          ReciptMainAccount: data.ReciptMainAccount,
          ReciptData,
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
  const { paymentReceivedId, status, RejectReson, Narration } = data;
  const narration = String(Narration ?? "").trim();
  const session = await mongoose.startSession();
  try {
    let resultId;
    await session.withTransaction(async () => {
      const doc = await paymentReceivedRepository.findLeanById(
        paymentReceivedId,
        session,
      );
      if (!doc) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.paymentReceivedNotFound,
        );
      }
      if (!isPaymentReceivedOpen(doc.status)) {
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

      // Accepted → BR voucher. Reject never creates one. Existing link is reused.
      await assertBankMainAccount(doc.ReciptMainAccount);
      const existingVoucher =
        await paymentReceivedRepository.findLinkedVoucherById(
          doc.Voucher,
          session,
        );
      let voucher = existingVoucher;
      if (voucher?._id) {
        voucher = await paymentReceivedRepository.setVoucherPosted(
          voucher._id,
          true,
          session,
        );
      } else if (!doc.Voucher) {
        voucher = await createBankReceiptService(
          {
            VoucherDate: doc.ReciptDate,
            PaidTo: doc.PaidTo || "",
            Type: doc.Type || "Online",
            VoucherMainAccount: idOf(doc.ReciptMainAccount) || doc.ReciptMainAccount,
            VoucharData: bankReceiptLinesFromReceipt(doc, narration),
            createdBy: userId,
          },
          userId,
          session,
        );
      }

      if (narration && voucher?._id) {
        const voucherLines = Array.isArray(voucher.VoucharData)
          ? voucher.VoucharData.map((line) => ({
              ...(line?.toObject?.() || line),
              Narration: narration,
            }))
          : [];
        if (voucherLines.length) {
          voucher.VoucharData = voucherLines;
          await voucher.save({ session });
        }
      }

      const receiptLines = Array.isArray(doc.ReciptData)
        ? doc.ReciptData.map((line) => ({
            ...(line?.toObject?.() || line),
            ...(narration ? { Narration: narration } : {}),
          }))
        : doc.ReciptData;

      await paymentReceivedRepository.updateById(
        doc._id,
        {
          status: "Accepted",
          ...(voucher?._id ? { Voucher: voucher._id } : {}),
          RejectReson: "",
          ...(narration ? { ReciptData: receiptLines } : {}),
        },
        session,
      );
      await writeActivityLog(
        {
          userId,
          action: "Post",
          page: "PaymentReciept",
          refNumber: voucher?.VoucherNumber || doc.ReciptNumber,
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

export const unpostPaymentReceivedVoucherService = async (data, userId) => {
  const { paymentReceivedId } = data;
  const session = await mongoose.startSession();
  try {
    let resultId;
    await session.withTransaction(async () => {
      const doc = await paymentReceivedRepository.findLeanById(
        paymentReceivedId,
        session,
      );
      if (!doc) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.paymentReceivedNotFound,
        );
      }
      if (!isPaymentReceivedPosted(doc.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.paymentReceivedNotPosted,
        );
      }

      await assertMonthOpen(doc.ReciptDate, userId);

      const voucher =
        (await paymentReceivedRepository.findLinkedVoucherById(
          doc.Voucher,
          session,
        )) ||
        (await paymentReceivedRepository.findVoucherByNumber(
          doc.ReciptNumber,
          session,
        ));
      if (voucher?._id) {
        await paymentReceivedRepository.setVoucherPosted(
          voucher._id,
          false,
          session,
        );
      }

      await paymentReceivedRepository.updateById(
        doc._id,
        {
          $set: {
            status: "Pending",
            RejectReson: "",
          },
        },
        session,
      );
      await writeActivityLog(
        {
          userId,
          action: "Unpost",
          page: "PaymentReciept",
          refNumber: doc.ReciptNumber,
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
    throw error;
  } finally {
    session.endSession();
  }
};

const wantsOpenOnly = (query = {}) => {
  const status = String(query.status || query.openOnly || "")
    .trim()
    .toLowerCase();
  return ["unposted", "open", "pending", "1", "true", "yes"].includes(status);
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
    openOnly: wantsOpenOnly(query),
  });
};

export const updatePaymentReceivedService = async (data, userId) => {
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const doc = await paymentReceivedRepository.findLeanById(
        data.paymentReceivedId,
        session,
      );
      if (!doc) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.paymentReceivedNotFound,
        );
      }
      if (isPaymentReceivedPosted(doc.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.paymentReceivedCannotEditPosted,
        );
      }
      if (isPaymentReceivedRejected(doc.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.paymentReceivedCannotEditRejected,
        );
      }

      await assertMonthOpen(doc.ReciptDate, userId);
      await assertMonthOpen(data.ReciptDate, userId);
      await assertBankMainAccount(data.ReciptMainAccount);

      if (!doc.isAdvance) {
        const oldKnockoff = buildKnockoffFromVoucharData(doc.ReciptData);
        if (oldKnockoff.length) {
          await applyInvoiceKnockoff({
            invoiceData: oldKnockoff,
            meta: knockoffMeta(doc),
            reverse: true,
            session,
          });
        }
      }

      const ReciptData = await stampSalesInvoiceStoreOnLines(
        withMainDebitLine(
          await applyPartyControlAccounts(data.ReciptData),
          data.ReciptMainAccount,
        ),
        session,
      );
      const isAdvance = isAdvanceReceipt(ReciptData);
      const knockoffRows = isAdvance
        ? []
        : buildKnockoffFromVoucharData(ReciptData);

      await paymentReceivedRepository.updateById(
        doc._id,
        {
          Ref: data.Ref || "",
          ReciptDate: data.ReciptDate,
          PaidTo: data.PaidTo || "",
          ReciptMainAccount: data.ReciptMainAccount,
          ReciptData,
          Type: data.Type || "",
          isAdvance,
        },
        session,
      );

      if (!isAdvance && knockoffRows.length) {
        await applyInvoiceKnockoff({
          invoiceData: knockoffRows,
          meta: {
            VoucherNumber: doc.ReciptNumber,
            VoucherType: "PRC",
            VoucherDate: data.ReciptDate,
          },
          reverse: false,
          session,
        });
      }

      await writeActivityLog(
        {
          userId,
          action: "update",
          page: "PaymentReciept",
          refNumber: doc.ReciptNumber,
          responseStatus: 200,
          payload: { ReciptNumber: doc.ReciptNumber },
        },
        session,
      );
      updatedId = doc._id;
    });

    return await paymentReceivedRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const deletePaymentReceivedService = async (data, user) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const doc = await paymentReceivedRepository.findLeanById(
        data.paymentReceivedId,
        session,
      );
      if (!doc) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.paymentReceivedNotFound,
        );
      }
      if (isPaymentReceivedPosted(doc.status)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.paymentReceivedCannotDeletePosted,
        );
      }

      await assertMonthOpen(doc.ReciptDate, user?.userId);

      const voucher =
        (await paymentReceivedRepository.findLinkedVoucherById(
          doc.Voucher,
          session,
        )) ||
        (await paymentReceivedRepository.findVoucherByNumber(
          doc.ReciptNumber,
          session,
        ));
      if (voucher?.status === true) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.paymentReceivedCannotDeletePosted,
        );
      }

      if (isPaymentReceivedOpen(doc.status) && !doc.isAdvance) {
        const knockoffRows = buildKnockoffFromVoucharData(doc.ReciptData);
        if (knockoffRows.length) {
          await applyInvoiceKnockoff({
            invoiceData: knockoffRows,
            meta: knockoffMeta(doc),
            reverse: true,
            session,
          });
        }
      }

      if (voucher?._id) {
        await paymentReceivedRepository.deleteVoucherById(voucher._id, session);
      }

      await paymentReceivedRepository.deleteById(doc._id, session);
      await writeActivityLog(
        {
          userId: user?.userId,
          action: "Delete",
          page: "PaymentReciept",
          refNumber: doc.ReciptNumber,
          responseStatus: 200,
          payload: { ReciptNumber: doc.ReciptNumber },
        },
        session,
      );
      deletedId = doc._id;
    });
    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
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
