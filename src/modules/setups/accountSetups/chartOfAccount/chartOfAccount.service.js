import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { filterReportChartAccounts } from "../../../../utils/userAccess.js";
import {
  ADMINISTRATIVE_ACCOUNT_FIELD_LABELS,
  AdministrativeRepository,
} from "../administrative/administrative.repository.js";
import { ChartOfAccountRepository } from "./chartOfAccount.repository.js";

const chartOfAccountRepository = new ChartOfAccountRepository();
const administrativeRepository = new AdministrativeRepository();

const sameId = (left, right) => String(left) === String(right);

const buildAccountCode = (stage, masterCode, lastAccount) => {
  if (stage === "1") {
    if (!lastAccount) return "1";
    const next = parseInt(lastAccount.AccountCode, 10) + 1;
    if (!Number.isFinite(next) || next >= 10) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.chartOfAccountCodeLimitReached,
      );
    }
    return String(next);
  }

  const width = stage === "4" ? 3 : 2;
  const max = stage === "4" ? 999 : 99;
  if (!lastAccount) return `${masterCode}${String(1).padStart(width, "0")}`;

  const lastCode = String(lastAccount.AccountCode || "");
  const suffix = lastCode.startsWith(masterCode)
    ? parseInt(lastCode.slice(masterCode.length), 10)
    : NaN;
  if (!Number.isFinite(suffix) || suffix >= max) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.chartOfAccountCodeLimitReached,
    );
  }
  return `${masterCode}${String(suffix + 1).padStart(width, "0")}`;
};

const loadParent = async (id, expectedStage, notFoundLabel) => {
  const record = await chartOfAccountRepository.findById(id);
  if (!record || record.softDelete) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, notFoundLabel);
  }
  if (record.Stage !== expectedStage) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.chartOfAccountStageMismatch,
    );
  }
  return record;
};

export const createChartOfAccountService = async (data, userId) => {
  const { Stage, AccountName, Type } = data;
  const payload = { AccountName, Stage, Type, isActive: true, userId };

  if (Stage === "1") {
    const last = await chartOfAccountRepository.findLastStage1();
    payload.AccountCode = buildAccountCode(Stage, "", last);
  }

  if (Stage === "2") {
    const stage1 = await loadParent(
      data.Stage1,
      "1",
      labels.chartOfAccountStage1NotFound,
    );
    payload.Stage1 = stage1._id;
    payload.masterCode = stage1.AccountCode;
    const last = await chartOfAccountRepository.findLastByMasterCode(
      payload.masterCode,
    );
    payload.AccountCode = buildAccountCode(Stage, payload.masterCode, last);
  }

  if (Stage === "3") {
    const stage1 = await loadParent(
      data.Stage1,
      "1",
      labels.chartOfAccountStage1NotFound,
    );
    const stage2 = await loadParent(
      data.Stage2,
      "2",
      labels.chartOfAccountStage2NotFound,
    );
    if (!sameId(stage2.Stage1, stage1._id)) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.chartOfAccountStageMismatch,
      );
    }
    payload.Stage1 = stage1._id;
    payload.Stage2 = stage2._id;
    payload.masterCode = stage2.AccountCode;
    const last = await chartOfAccountRepository.findLastByMasterCode(
      payload.masterCode,
    );
    payload.AccountCode = buildAccountCode(Stage, payload.masterCode, last);
  }

  if (Stage === "4") {
    const stage1 = await loadParent(
      data.Stage1,
      "1",
      labels.chartOfAccountStage1NotFound,
    );
    const stage2 = await loadParent(
      data.Stage2,
      "2",
      labels.chartOfAccountStage2NotFound,
    );
    const stage3 = await loadParent(
      data.Stage3,
      "3",
      labels.chartOfAccountStage3NotFound,
    );
    const chainMatches =
      sameId(stage2.Stage1, stage1._id) &&
      sameId(stage3.Stage1, stage1._id) &&
      sameId(stage3.Stage2, stage2._id);
    if (!chainMatches) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.chartOfAccountStageMismatch,
      );
    }
    payload.Stage1 = stage1._id;
    payload.Stage2 = stage2._id;
    payload.Stage3 = stage3._id;
    payload.masterCode = stage3.AccountCode;
    const last = await chartOfAccountRepository.findLastByMasterCode(
      payload.masterCode,
    );
    payload.AccountCode = buildAccountCode(Stage, payload.masterCode, last);
  }

  const created = await chartOfAccountRepository.create(payload);
  await chartOfAccountRepository.assignToUserChartOfAccounts(
    userId,
    created._id,
  );
  return await chartOfAccountRepository.findDetailedById(created._id);
};

export const updateChartOfAccountService = async (data, userId) => {
  const { chartOfAccountId, AccountName } = data;
  const record = await chartOfAccountRepository.findById(chartOfAccountId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.chartOfAccountNotFound);
  }
  await chartOfAccountRepository.updateById({
    _id: chartOfAccountId,
    AccountName,
    userId,
  });
  return await chartOfAccountRepository.findDetailedById(chartOfAccountId);
};

export const deleteChartOfAccountService = async (data, _userId) => {
  const { chartOfAccountId } = data;
  const record = await chartOfAccountRepository.findDetailedById(
    chartOfAccountId,
  );
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.chartOfAccountNotFound);
  }

  const adminFields =
    await administrativeRepository.findAccountFieldsInUse(chartOfAccountId);
  if (adminFields.length) {
    const fieldNames = adminFields
      .map((key) => ADMINISTRATIVE_ACCOUNT_FIELD_LABELS[key] || key)
      .join(", ");
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.chartOfAccountUsedInAdministrative}: ${fieldNames}`,
    );
  }

  const deleted = await chartOfAccountRepository.hardDeleteById(
    chartOfAccountId,
  );
  if (!deleted) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.chartOfAccountNotFound);
  }

  await chartOfAccountRepository.pullFromUserAssignments(chartOfAccountId);
  return record;
};

export const chartOfAccountListService = async () => {
  const accounts = await chartOfAccountRepository.findAll();
  return (Array.isArray(accounts) ? accounts : []).filter(
    (account) => !account?.softDelete,
  );
};

/**
 * Report COA dropdowns: assigned ChartOfAccounts only.
 * Empty assignment / Super Admin still sees the full non-deleted chart.
 * Active/inactive stays on the caller (`isSelectableAccount` / report queries).
 */
export const chartOfAccountListForReportsService = async (user) => {
  const accounts = await chartOfAccountRepository.findAll();
  const live = (Array.isArray(accounts) ? accounts : []).filter(
    (account) => !account?.softDelete,
  );
  return filterReportChartAccounts(live, user);
};

export const chartOfAccountStage4Service = async () => {
  const accounts = await chartOfAccountRepository.findStage4();
  return Array.isArray(accounts) ? accounts : [];
};

export const chartOfAccountBalanceService = async (chartOfAccountId) => {
  const record = await chartOfAccountRepository.findById(chartOfAccountId);
  if (!record || record.softDelete) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.chartOfAccountNotFound);
  }
  const totals = await chartOfAccountRepository.getAccountBalance(
    chartOfAccountId,
  );
  return {
    accountId: String(record._id),
    accountName: record.AccountName,
    accountCode: record.AccountCode,
    stage: record.Stage,
    isActive: record.isActive !== false,
    totalDebit: totals.totalDebit,
    totalCredit: totals.totalCredit,
    balance: totals.balance,
    canDeactivate: totals.canDeactivate,
  };
};

export const toggleChartOfAccountStatusService = async (data, userId) => {
  const { chartOfAccountId, isActive } = data;
  const record = await chartOfAccountRepository.findById(chartOfAccountId);
  if (!record || record.softDelete) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.chartOfAccountNotFound);
  }

  if (String(record.Stage) !== "4") {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.chartOfAccountOnlyStage4Toggle,
    );
  }

  const nextActive = Boolean(isActive);
  if (!nextActive) {
    const totals = await chartOfAccountRepository.getAccountBalance(
      chartOfAccountId,
    );
    if (!totals.canDeactivate) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.chartOfAccountBalanceNotZero} (${totals.balance})`,
      );
    }
  }

  await chartOfAccountRepository.setActiveById({
    _id: chartOfAccountId,
    isActive: nextActive,
    userId,
  });

  return await chartOfAccountRepository.findDetailedById(chartOfAccountId);
};
