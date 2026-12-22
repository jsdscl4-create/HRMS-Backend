import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import {
  applyInvoiceKnockoff,
  isSalesReturnKnockoffLine,
  resolveInvoiceAdjustKnockoff,
} from "../../../utils/knockoff.js";
import { money } from "../../../utils/number.js";
import { idHex, idOf } from "../../../utils/objectId.js";
import {
  assertAdminAccountsPresent,
  assertVoucherLinesHaveAccounts,
  loadAdministrativeStrict,
  requireAdminAccount,
} from "../../../utils/assertAdminVoucherAccounts.js";
import {
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../utils/voucherCode.js";
import { AdjustVoucherRepository } from "./adjustVoucher.repository.js";

const adjustVoucherRepository = new AdjustVoucherRepository();

const assertMonthOpen = async (voucherDate, userId) => {
  const closeMonths =
    await adjustVoucherRepository.findUserCloseMonths(userId);
  if (isMonthClosed(voucherDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }
};

const lineAmount = (line) => {
  const credit = Number(line?.Credit) || 0;
  const debit = Number(line?.Debit) || 0;
  return credit > 0 ? credit : debit;
};

const isAdvanceLine = (line) =>
  String(line?.ClientRef2 || "")
    .trim()
    .toLowerCase()
    .includes("advance");

const appendInvoiceRef = (clientRef2, invoice) => {
  const current = String(clientRef2 || "").trim();
  const inv = String(invoice || "").trim();
  if (!inv) return current;
  if (!current) return inv;
  if (
    current
      .split(",")
      .map((p) => p.trim())
      .includes(inv)
  ) {
    return current;
  }
  return `${current} , ${inv}`;
};

const applyOpeningInvoice = async ({
  opening,
  invoiceNumber,
  invoiceAmount,
  session,
}) => {
  const invoiceData = Array.isArray(opening.InvoiceData)
    ? [...opening.InvoiceData]
    : [];
  const idx = invoiceData.findIndex(
    (inv) => String(inv?.Invoice || "").trim() === invoiceNumber,
  );
  if (idx < 0) return false;

  const inv = { ...(invoiceData[idx].toObject?.() || invoiceData[idx]) };
  const remaining = money(inv.RemaingAmount ?? inv.RemainingAmount ?? 0);
  const amount = money(invoiceAmount);
  if (amount > remaining) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.adjustVoucherAmountExceedsInvoice}: ${invoiceNumber}. Required: ${amount}, Remaining: ${remaining}`,
    );
  }

  const nextReceived = money(Number(inv.RecivedAmount || 0) + amount);
  const nextRemaining = money(Math.max(remaining - amount, 0));

  inv.RecivedAmount = nextReceived;
  inv.RemaingAmount = nextRemaining;
  invoiceData[idx] = inv;

  await adjustVoucherRepository.updateOpeningById(
    opening._id,
    invoiceData,
    session,
  );
  return true;
};

const applySalesInvoice = async ({
  salesInvoice,
  invoiceAmount,
  meta,
  session,
}) => {
  const total = money(salesInvoice.TotalAmount);
  const received = money(salesInvoice.RecivedAmount);
  const storedRemaining = salesInvoice.RemainingAmount;
  const remaining =
    storedRemaining != null && storedRemaining !== ""
      ? money(storedRemaining)
      : money(Math.max(total - received, 0));
  const amount = money(invoiceAmount);

  if (amount > remaining) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.adjustVoucherAmountExceedsInvoice}: ${salesInvoice.SalesInvoice}. Required: ${amount}, Remaining: ${remaining}`,
    );
  }

  const nextReceived = money(received + amount);
  const nextRemaining = money(Math.max(remaining - amount, 0));
  const paymentDetail = Array.isArray(salesInvoice.PaymentDetail)
    ? [...salesInvoice.PaymentDetail]
    : [];

  paymentDetail.push({
    VoucherNumber: meta.VoucherNumber,
    VoucherType: meta.VoucherType,
    VoucherDate: meta.VoucherDate,
    Ref: meta.Ref || salesInvoice.SalesInvoice,
    amount,
    adjust: true,
    at: new Date(),
  });

  await adjustVoucherRepository.updateSalesInvoice(
    salesInvoice._id,
    {
      RecivedAmount: nextReceived,
      RemainingAmount: nextRemaining,
      PaymentDetail: paymentDetail,
    },
    session,
  );
};

const syncPaymentReceivedLine = async ({
  voucherId,
  entryId,
  invoice,
  invoiceAmount,
  session,
}) => {
  const paymentReceived =
    await adjustVoucherRepository.findPaymentReceivedByVoucher(
      voucherId,
      session,
    );
  if (!paymentReceived) return;

  paymentReceived.ReciptData = (paymentReceived.ReciptData || []).map(
    (item) => {
      if (Number(item.id) !== Number(entryId)) return item;
      const plain = item.toObject?.() || item;
      return {
        ...plain,
        ClientRef2: appendInvoiceRef(plain.ClientRef2, invoice),
        Remain: Number(plain.Remain || 0) + Number(invoiceAmount),
      };
    },
  );
  await adjustVoucherRepository.savePaymentReceived(paymentReceived, session);
};

export const knockoffDataService = async (clientId) => {
  if (!clientId || !/^[a-fA-F0-9]{24}$/.test(String(clientId))) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.adjustVoucherNotFound);
  }

  const want = String(clientId);

  const [
    advanceLines,
    salesReturnLines,
    salesInvoices,
    distributorInvoices,
    openings,
  ] = await Promise.all([
    adjustVoucherRepository.findAdvanceVoucherLinesByClient(clientId),
    adjustVoucherRepository.findSalesReturnVoucherLinesByClient(clientId),
    adjustVoucherRepository.findOpenSalesInvoicesByClient(clientId),
    adjustVoucherRepository.findOpenDistributorInvoicesByClient(clientId),
    adjustVoucherRepository.findOpenOpeningInvoicesByClient(clientId),
  ]);

  const seenVouchers = new Set();
  const voucherOptions = [...(advanceLines || []), ...(salesReturnLines || [])]
    .map((line) => {
      const available = money(line.available);
      const entryId = Number(line.entryId);
      return {
        voucherNumber: line.voucherNumber,
        voucherType: line.voucherType,
        entryId: Number.isFinite(entryId) ? entryId : 1,
        available,
        label: `${line.voucherNumber} (${available})`,
      };
    })
    .filter((line) => {
      const key = `${line.voucherNumber}:${line.entryId}`;
      if (seenVouchers.has(key)) return false;
      seenVouchers.add(key);
      return true;
    })
    .sort((a, b) =>
      String(b.voucherNumber).localeCompare(String(a.voucherNumber)),
    );

  const invoiceMap = new Map();

  for (const invoice of salesInvoices || []) {
    const total = Number(invoice.TotalAmount) || 0;
    const received = Number(invoice.RecivedAmount) || 0;
    const remaining =
      invoice.RemainingAmount != null && invoice.RemainingAmount !== ""
        ? money(invoice.RemainingAmount)
        : money(Math.max(total - received, 0));
    if (remaining <= 0) continue;
    const number = String(
      invoice.SalesInvoice || invoice.SalesFlowRef || "",
    ).trim();
    if (!number) continue;
    invoiceMap.set(number, {
      invoice: number,
      remaining,
      label: `${number} (${remaining})`,
      source: "sales",
    });
  }

  for (const invoice of distributorInvoices || []) {
    const remaining = money(Number(invoice.Remaining) || 0);
    if (remaining <= 0) continue;
    const number = String(
      invoice.DitributorInvoiceCode || invoice.DcNumber || "",
    ).trim();
    if (!number || invoiceMap.has(number)) continue;
    invoiceMap.set(number, {
      invoice: number,
      remaining,
      label: `${number} (${remaining})`,
      source: "distributor",
    });
  }

  for (const opening of openings || []) {
    const rows = Array.isArray(opening.InvoiceData) ? opening.InvoiceData : [];
    rows.forEach((row) => {
      if (idOf(row?.Client) !== want) return;
      const remaining = money(
        Number(row.RemaingAmount ?? row.RemainingAmount ?? 0),
      );
      if (remaining <= 0) return;
      const number = String(row.Invoice || "").trim();
      if (!number || invoiceMap.has(number)) return;
      invoiceMap.set(number, {
        invoice: number,
        remaining,
        label: `${number} (${remaining})`,
        source: "opening",
      });
    });
  }

  return {
    vouchers: voucherOptions,
    invoices: [...invoiceMap.values()],
  };
};

export const adjustVoucherService = async (data, userId) => {
  const voucherNumber = String(data.voucherNumber || "").trim();
  const entryId = Number(data.entryId);
  const invoice = String(data.invoice || "").trim();
  const invoiceAmount = Number(data.invoiceAmount);

  const session = await mongoose.startSession();
  try {
    let voucherId;
    await session.withTransaction(async () => {
      const voucher = await adjustVoucherRepository.findVoucherByNumber(
        voucherNumber,
        session,
      );
      if (!voucher) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.adjustVoucherNotFound,
        );
      }

      await assertMonthOpen(voucher.VoucherDate, userId);

      const lines = Array.isArray(voucher.VoucharData)
        ? voucher.VoucharData
        : [];
      // Prefer explicit line.id; legacy rows may omit id → fall back to 1-based index
      let lineIndex = lines.findIndex((item) => Number(item.id) === entryId);
      if (lineIndex < 0 && entryId >= 1 && entryId <= lines.length) {
        lineIndex = entryId - 1;
      }
      if (lineIndex < 0) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.adjustVoucherEntryNotFound,
        );
      }

      const line = lines[lineIndex];
      const salesReturnLine = isSalesReturnKnockoffLine(voucher, line, lines);
      if (!isAdvanceLine(line) && !salesReturnLine) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.adjustVoucherNotAdvance,
        );
      }

      const advanceTotal = lineAmount(line);
      const used = Number(line.Remain || 0);
      const available = money(Math.max(advanceTotal - used, 0));
      const amount = money(invoiceAmount);
      if (amount > available) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          `${labels.adjustVoucherAmountExceedsAdvance}. Required: ${amount}, Available: ${available}`,
        );
      }

      // Sales / distributor / opening invoices
      await applyInvoiceKnockoff({
        invoiceData: [{ Ref: invoice, amount }],
        meta: {
          VoucherNumber: voucher.VoucherNumber,
          VoucherType: voucher.VoucherType,
          VoucherDate: voucher.VoucherDate,
          Ref: invoice,
        },
        reverse: false,
        session,
      });

      const plainLine = line.toObject?.() || { ...line };
      lines[lineIndex] = {
        ...plainLine,
        ClientRef2: appendInvoiceRef(plainLine.ClientRef2, invoice),
        Remain: money(used + amount),
        Ref: plainLine.Ref || invoice,
      };
      voucher.VoucharData = lines;
      await adjustVoucherRepository.saveVoucher(voucher, session);

      await syncPaymentReceivedLine({
        voucherId: voucher._id,
        entryId,
        invoice,
        invoiceAmount: amount,
        session,
      });

      voucherId = voucher._id;
    });

    return await adjustVoucherRepository.findDetailedVoucherById(voucherId);
  } finally {
    session.endSession();
  }
};

const assertJvBalance = (rows) => {
  let TotalDebit = 0;
  let TotalCredit = 0;
  for (const line of rows || []) {
    TotalDebit += Number(line.Debit) || 0;
    TotalCredit += Number(line.Credit) || 0;
  }
  TotalDebit = money(TotalDebit);
  TotalCredit = money(TotalCredit);
  if (TotalDebit <= 0 || TotalCredit <= 0 || TotalDebit !== TotalCredit) {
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
    value === "True" ||
    value === "true" ||
    value === "Post"
  ) {
    return true;
  }
  if (
    value === false ||
    value === "False" ||
    value === "false" ||
    value === "Unpost"
  ) {
    return false;
  }
  return Boolean(value);
};

/** Invoice adjust: JV create + knockoff against invoiceData.inv */
export const invoiceAdjustJvService = async (data, userId) => {
  await assertMonthOpen(data.VoucherDate, userId);

  // Credit side must use Administrative Customers — FE cannot bypass with empty/wrong Account.
  const admin = await loadAdministrativeStrict();
  const customers = requireAdminAccount(admin, "customers", "Customers");
  assertAdminAccountsPresent(admin, customers.id ? [] : [customers.missing]);

  const debitAccount = idHex(data?.VoucharData?.[0]?.Account);
  if (!debitAccount) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.adjustVoucherInvoiceDataRequired,
    );
  }

  const sourceLines = Array.isArray(data.VoucharData) ? data.VoucharData : [];
  const VoucharData = sourceLines.map((line, index) => {
    const plain = line?.toObject?.() || { ...line };
    if (index === 0) {
      return { ...plain, Account: debitAccount };
    }
    return { ...plain, Account: customers.id };
  });
  assertVoucherLinesHaveAccounts(VoucharData);

  const { TotalDebit, TotalCredit } = assertJvBalance(VoucharData);
  const invoiceData = resolveInvoiceAdjustKnockoff(
    data.invoiceData,
    VoucharData,
  );

  if (!invoiceData.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.adjustVoucherInvoiceDataRequired,
    );
  }

  const session = await mongoose.startSession();
  try {
    let createdId;
    await session.withTransaction(async () => {
      const prefix = getReceiptMonthPrefix("JV", data.VoucherDate);
      const lastNumber =
        await adjustVoucherRepository.findLastJvNumberForMonth(
          prefix,
          session,
        );
      const VoucherNumber = getNextReceiptVoucherNumber(
        "JV",
        data.VoucherDate,
        lastNumber,
      );

      const created = await adjustVoucherRepository.createVoucher(
        {
          VoucherType: "JV",
          VoucherNumber,
          VoucherDate: data.VoucherDate,
          Cheque: data.Cheque || "",
          Remarks: data.Remarks || "",
          Ref: data.Ref || "",
          // Invoice adjust creates a posted JV (knockoff applied in same txn)
          status: normalizeStatus(
            data.status === undefined || data.status === null || data.status === ""
              ? true
              : data.status,
          ),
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
        meta: {
          VoucherNumber: created.VoucherNumber,
          VoucherType: "JV",
          VoucherDate: created.VoucherDate,
        },
        reverse: false,
        session,
      });

      createdId = created._id;
    });

    return await adjustVoucherRepository.findDetailedVoucherById(createdId);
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
