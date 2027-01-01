import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import EmployeeAdvanceAccountModal from "../../../model/employeeAdvanceAccount.model.js";
import EmployeeEBFAccountModal from "../../../model/employeeEbfAccount.model.js";
import EmployeeLoanAccountModal from "../../../model/employeeLoanAccount.model.js";
import { ChartOfAccount } from "../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { Customer } from "../../setups/customerSetups/customer/customer.model.js";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { Store } from "../../setups/userSetups/store/store.model.js";
import { writeActivityLog } from "../../../utils/activityLog.js";
import { applyPartyControlAccounts } from "../../../utils/applyPartyControlAccounts.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { money } from "../../../utils/number.js";
import { idHex, objectIdIn } from "../../../utils/objectId.js";
import {
  getBankPaymentMonthPrefix,
  getCashPaymentMonthPrefix,
  getNextBankPaymentVoucherNumber,
  getNextCashPaymentVoucherNumber,
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../utils/voucherCode.js";
import { fillEmptyMainAccountNarration } from "../../../utils/voucherLineOrder.js";
import { VoucherUploadRepository } from "./voucherUpload.repository.js";

const voucherUploadRepository = new VoucherUploadRepository();

const VOUCHER_TYPES = new Set(["BP", "BR", "CP", "CR", "JV"]);

const employeeModels = {
  EBF: EmployeeEBFAccountModal,
  Loan: EmployeeLoanAccountModal,
  Advance: EmployeeAdvanceAccountModal,
};

const normalizeVoucherDate = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  const day = String(value ?? "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.voucherUploadDateInvalid);
  }
  return day;
};

const postedStatus = (voucherType) =>
  voucherType === "BP" || voucherType === "CP" ? "Post" : true;

const prefixOf = (voucherType, voucherDate) => {
  if (voucherType === "BP") return getBankPaymentMonthPrefix(voucherDate);
  if (voucherType === "CP") return getCashPaymentMonthPrefix(voucherDate);
  return getReceiptMonthPrefix(voucherType, voucherDate);
};

const nextNumberOf = (voucherType, voucherDate, lastNumber) => {
  if (voucherType === "BP") {
    return getNextBankPaymentVoucherNumber(voucherDate, lastNumber);
  }
  if (voucherType === "CP") {
    return getNextCashPaymentVoucherNumber(voucherDate, lastNumber);
  }
  return getNextReceiptVoucherNumber(voucherType, voucherDate, lastNumber);
};

const lineAmount = (value) => money(Number(value) || 0);

const assertLineAmounts = (line) => {
  const debit = lineAmount(line.Debit);
  const credit = lineAmount(line.Credit);
  if (debit > 0 && credit > 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.voucherUploadDebitCreditBoth,
    );
  }
  if (debit <= 0 && credit <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.voucherUploadDebitCreditEmpty,
    );
  }
  return { debit, credit };
};

const employeeIdsOf = (line) =>
  ["EBF", "Loan", "Advance"]
    .map((key) => ({ key, id: idHex(line?.[key]) }))
    .filter((item) => item.id);

const loadIds = async (Model, ids) => {
  const query = objectIdIn(ids);
  if (!query) return new Set();
  const rows = await Model.find({ _id: query }).select("_id").lean();
  return new Set(rows.map((row) => String(row._id)));
};

const assertMasters = async (vouchers) => {
  const accountIds = [];
  const storeIds = [];
  const clientIds = [];
  const distributorIds = [];
  const employeeIds = { EBF: [], Loan: [], Advance: [] };

  vouchers.forEach((voucher) => {
    accountIds.push(voucher.VoucherMainAccount);
    (voucher.VoucharData || []).forEach((line) => {
      accountIds.push(line.Account);
      if (line.store) storeIds.push(line.store);
      if (line.Client) clientIds.push(line.Client);
      if (line.Distrbutor) distributorIds.push(line.Distrbutor);
      employeeIdsOf(line).forEach((item) => employeeIds[item.key].push(item.id));
    });
  });

  const [accounts, stores, clients, distributors, ebf, loan, advance] =
    await Promise.all([
      loadIds(ChartOfAccount, accountIds),
      loadIds(Store, storeIds),
      loadIds(Customer, clientIds),
      loadIds(Distributor, distributorIds),
      loadIds(employeeModels.EBF, employeeIds.EBF),
      loadIds(employeeModels.Loan, employeeIds.Loan),
      loadIds(employeeModels.Advance, employeeIds.Advance),
    ]);

  const missing = (ids, found) =>
    ids.some((id) => id && !found.has(String(idHex(id) || id)));

  if (missing(accountIds, accounts)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.voucherUploadAccountMissing);
  }
  if (missing(storeIds, stores)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.voucherUploadStoreMissing);
  }
  if (missing(clientIds, clients) || missing(distributorIds, distributors)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.voucherUploadVendorMissing);
  }
  if (
    missing(employeeIds.EBF, ebf) ||
    missing(employeeIds.Loan, loan) ||
    missing(employeeIds.Advance, advance)
  ) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.voucherUploadEmployeeMissing,
    );
  }
};

const prepareVoucher = async (item, closeMonths) => {
  const voucherType = String(item.VoucherType ?? "")
    .trim()
    .toUpperCase();
  if (!VOUCHER_TYPES.has(voucherType)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.voucherUploadTypeInvalid);
  }

  const voucherDate = normalizeVoucherDate(item.VoucherDate);
  if (isMonthClosed(voucherDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }

  const rawLines = Array.isArray(item.VoucharData) ? item.VoucharData : [];
  if (!rawLines.length) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.voucherUploadLinesRequired);
  }

  rawLines.forEach((line) => {
    assertLineAmounts(line);
    const hits = employeeIdsOf(line);
    if (hits.length > 1) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.employeeAccountOnlyOne);
    }
    if (!idHex(line.Account) && !hits.length) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.voucherUploadAccountMissing,
      );
    }
  });

  const lines = await applyPartyControlAccounts(
    rawLines.map((line) => ({
      Account: idHex(line.Account) || undefined,
      Client: idHex(line.Client) || undefined,
      Distrbutor: idHex(line.Distrbutor) || undefined,
      EBF: idHex(line.EBF) || "",
      Loan: idHex(line.Loan) || "",
      Advance: idHex(line.Advance) || "",
      store: idHex(line.store) || undefined,
      Slip: String(line.Slip ?? line.slip ?? "").trim(),
      Narration: String(line.Narration ?? "").trim(),
      Debit: lineAmount(line.Debit),
      Credit: lineAmount(line.Credit),
    })),
  );

  lines.forEach((line) => {
    if (!idHex(line.Account)) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.voucherUploadAccountMissing,
      );
    }
  });

  const TotalDebit = money(
    lines.reduce((sum, line) => sum + lineAmount(line.Debit), 0),
  );
  const TotalCredit = money(
    lines.reduce((sum, line) => sum + lineAmount(line.Credit), 0),
  );
  if (TotalDebit !== TotalCredit || TotalDebit <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.voucherUploadBalanceInvalid,
    );
  }

  const cheque = String(item.ChequeNumber ?? item.Cheque ?? "").trim();
  return {
    VoucherType: voucherType,
    VoucherDate: new Date(`${voucherDate}T00:00:00.000Z`),
    voucherDate,
    VoucherMainAccount: idHex(item.VoucherMainAccount),
    ChequeNumber: cheque,
    Cheque: cheque,
    Remarks: String(item.Remarks ?? "").trim(),
    PaidFor: "other",
    status: postedStatus(voucherType),
    TotalDebit,
    TotalCredit,
    VoucharData:
      voucherType === "JV"
        ? lines
        : fillEmptyMainAccountNarration(lines, idHex(item.VoucherMainAccount)),
  };
};

export const pushVoucherBulkService = async (items, userId) => {
  const vouchers = Array.isArray(items) ? items : [];
  if (!vouchers.length) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.voucherUploadEmpty);
  }

  const closeMonths = await voucherUploadRepository.findUserCloseMonths(userId);
  await assertMasters(vouchers);
  const prepared = [];
  for (const item of vouchers) {
    prepared.push(await prepareVoucher(item, closeMonths));
  }

  const session = await mongoose.startSession();
  const created = [];
  try {
    await session.withTransaction(async () => {
      const lastByPrefix = new Map();
      for (const voucher of prepared) {
        const prefix = prefixOf(voucher.VoucherType, voucher.voucherDate);
        const cacheKey = `${voucher.VoucherType}:${prefix}`;
        if (!lastByPrefix.has(cacheKey)) {
          lastByPrefix.set(
            cacheKey,
            await voucherUploadRepository.findLastNumber(
              voucher.VoucherType,
              prefix,
              session,
            ),
          );
        }
        const VoucherNumber = nextNumberOf(
          voucher.VoucherType,
          voucher.voucherDate,
          lastByPrefix.get(cacheKey),
        );
        const duplicate = await voucherUploadRepository.findByNumber(
          VoucherNumber,
          session,
        );
        if (duplicate) {
          throw new AppError(
            HTTP_STATUS.CONFLICT,
            labels.voucherUploadNumberExists,
          );
        }
        const { voucherDate: _voucherDate, ...doc } = voucher;
        const saved = await voucherUploadRepository.create(
          {
            ...doc,
            VoucherNumber,
            createdBy: userId,
          },
          session,
        );
        lastByPrefix.set(cacheKey, VoucherNumber);
        created.push({
          _id: saved._id,
          VoucherType: saved.VoucherType,
          VoucherNumber: saved.VoucherNumber,
        });
        await writeActivityLog(
          {
            userId,
            action: "create",
            page: "Voucher",
            refNumber: saved.VoucherNumber,
            responseStatus: 200,
            payload: { VoucherType: saved.VoucherType, source: "VoucherUpload" },
          },
          session,
        );
      }
    });
    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error?.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.voucherUploadNumberExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};
