import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import EmployeeAdvanceAccountModal from "../../../../model/employeeAdvanceAccount.model.js";
import EmployeeEBFAccountModal from "../../../../model/employeeEbfAccount.model.js";
import EmployeeLoanAccountModal from "../../../../model/employeeLoanAccount.model.js";
import { resolveAdminAccountId } from "../../../../utils/administrativeAccounts.js";
import { loadAdministrativeStrict } from "../../../../utils/assertAdminVoucherAccounts.js";
import { idHex } from "../../../../utils/objectId.js";

export const EMPLOYEE_ACCOUNT_TYPES = {
  EBF: {
    Model: EmployeeEBFAccountModal,
    prefix: "EBF-",
    adminKey: "ebfAccount",
  },
  Loan: {
    Model: EmployeeLoanAccountModal,
    prefix: "Loan-",
    adminKey: "loanAccount",
  },
  Advance: {
    Model: EmployeeAdvanceAccountModal,
    prefix: "Advance-",
    adminKey: "advanceAccount",
  },
};

const configOf = (type) => {
  const config = EMPLOYEE_ACCOUNT_TYPES[type];
  if (!config) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.employeeAccountNotFound);
  }
  return config;
};

const cleanName = (type, value) => {
  const name = String(value ?? "").trim();
  if (!name) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.employeeAccountNameRequired,
    );
  }
  const prefix = configOf(type).prefix;
  if (!name.toLowerCase().startsWith(prefix.toLowerCase())) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.employeeAccountNamePrefix} ${prefix}`,
    );
  }
  return name;
};

const payloadOf = async (type, body = {}) => {
  const empId = idHex(body.empId);
  let account = idHex(body.account) || "";
  if (!account) {
    const admin = await loadAdministrativeStrict();
    account = resolveAdminAccountId(admin, configOf(type).adminKey) || "";
  }
  return {
    name: cleanName(type, body.name),
    account,
    AccountRef: String(body.AccountRef ?? "").trim(),
    Store: String(body.Store ?? "0").trim() || "0",
    ...(empId ? { empId } : {}),
  };
};

export const listEmployeeAccounts = async (type) => {
  const { Model } = configOf(type);
  return Model.find({}).sort({ name: 1 }).lean();
};

export const getEmployeeAccount = async (type, id) => {
  const { Model } = configOf(type);
  const row = await Model.findById(id).lean();
  if (!row) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.employeeAccountNotFound);
  }
  return row;
};

export const createEmployeeAccount = async (type, body) => {
  const { Model } = configOf(type);
  return Model.create(await payloadOf(type, body));
};

export const updateEmployeeAccount = async (type, id, body) => {
  const { Model } = configOf(type);
  const existing = await Model.findById(id).lean();
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.employeeAccountNotFound);
  }
  const row = await Model.findByIdAndUpdate(
    id,
    await payloadOf(type, {
      ...body,
      account: body.account ?? existing.account,
      empId: body.empId ?? existing.empId,
      Store: body.Store ?? existing.Store,
    }),
    {
      new: true,
      runValidators: true,
    },
  ).lean();
  return row;
};
