import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { getNextCode } from "../../../utils/nextCode.js";
import { buildDistributorSalesVoucherNumber } from "../../../utils/voucherCode.js";
import { DistributorSaleInvoiceRepository } from "./saleInvoice.repository.js";

const repository = new DistributorSaleInvoiceRepository();

const money = (n) => Math.round((Number(n) || 0) * 100) / 100;

const sumInvoiceTotal = (rows = []) =>
  money(
    rows.reduce(
      (sum, row) =>
        sum +
        (Number(row?.netAmuntWithAdvnaceTax) ||
          Number(row?.netAmount) ||
          Number(row?.ValueAfterDiscout) ||
          Number(row?.GrossAmount) ||
          0),
      0,
    ),
  );

const assertVoucherBalance = (rows) => {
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
      labels.distributorSaleInvoiceVoucherBalanceInvalid,
    );
  }
  return { TotalDebit, TotalCredit };
};

export const createDistributorSaleInvoiceService = async (data, userId) => {
  const closeMonths = await repository.findUserCloseMonths(userId);
  if (isMonthClosed(data.InvoiceDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }

  const dist = await repository.findDistributorById(data.Distrbutor);
  if (!dist) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }

  const { TotalDebit, TotalCredit } = assertVoucherBalance(data.VoucharData);

  const totalFromBody = Number(data.TotalAmount);
  const TotalAmount =
    Number.isFinite(totalFromBody) && totalFromBody > 0
      ? money(totalFromBody)
      : sumInvoiceTotal(data.InvoiceData);

  const received = money(data.RecivedAmount);
  const remainingFromBody = Number(data.Remaining);
  const Remaining =
    Number.isFinite(remainingFromBody) && remainingFromBody >= 0
      ? money(remainingFromBody)
      : money(Math.max(TotalAmount - received, 0));

  const session = await mongoose.startSession();
  try {
    let createdId;
    await session.withTransaction(async () => {
      const dc = await repository.findDcByCode(data.DcNumber, session);
      if (!dc) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.deliveryChallanNotFound,
        );
      }
      if (dc.PostStatus === "Cancelled") {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.distributorSaleInvoiceDcCancelled,
        );
      }
      if (dc.PostStatus === "Invoiced") {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          labels.distributorSaleInvoiceDcAlreadyInvoiced,
        );
      }

      const lastCode = await repository.findLastInvoiceCode(session);
      const DitributorInvoiceCode = getNextCode(lastCode);
      const VoucherNumber =
        buildDistributorSalesVoucherNumber(DitributorInvoiceCode);

      await repository.createVoucher(
        {
          VoucherType: "DSL",
          VoucherNumber,
          VoucherDate: data.InvoiceDate,
          Ref: DitributorInvoiceCode,
          Remarks: data.Remarks || "",
          VoucherMainAccount: data.VoucherMainAccount,
          VoucharData: data.VoucharData,
          TotalDebit,
          TotalCredit,
          status: true,
          createdBy: userId,
        },
        session,
      );

      const created = await repository.create(
        {
          DitributorInvoiceCode,
          InvoiceData: data.InvoiceData,
          Distrbutor: data.Distrbutor,
          Store: data.Store,
          InvoiceDate: data.InvoiceDate,
          PostStatus: "Posted",
          DcNumber: data.DcNumber,
          Advance: Number(data.Advance) || 0,
          AdvancePay: data.AdvancePay || "No",
          Remaining,
          RecivedAmount: received,
          TotalAmount,
          AddAmount: data.AddAmount || "",
          LessAmount: data.LessAmount || "",
          LessAdvanceDis: data.LessAdvanceDis || "",
          PerDiscount: data.PerDiscount || "",
          VoucherRef: VoucherNumber,
          createdBy: userId,
        },
        session,
      );

      await repository.updateDcStatusByCode(
        data.DcNumber,
        "Invoiced",
        session,
      );

      createdId = created._id;
    });

    return await repository.findDetailedById(createdId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.distributorSaleInvoiceAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const distributorSaleInvoiceListService = async () =>
  repository.findAll();

export const distributorSaleInvoiceDetailService = async (invoiceId) => {
  const doc = await repository.findDetailedById(invoiceId);
  if (!doc) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.distributorSaleInvoiceNotFound,
    );
  }
  return doc;
};

export const distributorLedgerService = async (distributorId) => {
  const dist = await repository.findDistributorById(distributorId);
  if (!dist) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }

  const ledger = await repository.findLedgerByDistributor(distributorId);
  return {
    distributor: {
      _id: dist._id,
      DistrbutorSystemCode: dist.DistrbutorSystemCode,
      DistrbutorName: dist.DistrbutorName,
      CreditLimit: Number(dist.CreditLimit) || 0,
      CreditDays: Number(dist.CreditDays) || 0,
    },
    entries: ledger.entries,
    totalDebit: ledger.totalDebit,
    totalCredit: ledger.totalCredit,
    // Debit - Credit (negative allowed)
    totalBalance: ledger.totalBalance,
    entryCount: ledger.entryCount,
  };
};

export const distributorPriceListService = async (distributorId) => {
  const result = await repository.findPriceListByDistributor(distributorId);
  if (!result.distributor) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }
  // No assigned price list → still 200 so FE can fall back to product rates
  return {
    distributor: result.distributor,
    priceList: result.priceList || null,
  };
};
