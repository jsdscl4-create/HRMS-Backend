import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import EBFAccountModal from "../model/ebfAccount.model.js";
import EmployeeAdvanceAccountModal from "../model/employeeAdvanceAccount.model.js";
import EmployeeEBFAccountModal from "../model/employeeEbfAccount.model.js";
import EmployeeLoanAccountModal from "../model/employeeLoanAccount.model.js";
import { Customer } from "../modules/setups/customerSetups/customer/customer.model.js";
import { Distributor } from "../modules/setups/distributorSetups/distributor/distributor.model.js";
import { Transporter } from "../modules/setups/distributorSetups/transporter/transporter.model.js";
import { Vendor } from "../modules/setups/productSetup/vendor/vendor.model.js";
import { loadAdministrativeStrict } from "./assertAdminVoucherAccounts.js";
import { resolveAdminAccountId } from "./administrativeAccounts.js";
import { idHex } from "./objectId.js";

const idOfField = (line, keys) => {
  for (const key of keys) {
    const id = idHex(line?.[key]);
    if (id) return id;
  }
  return "";
};

const loadIdSet = async (Model, ids) => {
  if (!ids.length) return new Set();
  const rows = await Model.find({ _id: { $in: ids } })
    .select({ _id: 1 })
    .lean();
  return new Set(rows.map((row) => String(row._id)));
};

const loadByIds = async (Model, ids) => {
  if (!ids.length) return new Map();
  const rows = await Model.find({ _id: { $in: ids } }).lean();
  return new Map(rows.map((row) => [String(row._id), row]));
};

const EMPLOYEE_LINE_FIELDS = [
  { key: "EBF", Model: EmployeeEBFAccountModal, adminKey: "ebfAccount" },
  { key: "Loan", Model: EmployeeLoanAccountModal, adminKey: "loanAccount" },
  {
    key: "Advance",
    Model: EmployeeAdvanceAccountModal,
    adminKey: "advanceAccount",
  },
];

const employeeControlAccount = (employee, admin, adminKey, name) => {
  const own = idHex(employee?.account);
  if (own) return own;
  const adminId = resolveAdminAccountId(admin, adminKey);
  if (adminId) return adminId;
  throw new AppError(
    HTTP_STATUS.BAD_REQUEST,
    `${name} ${labels.employeeControlAccountMissing}`,
  );
};

const requireControlAccount = (admin, key, message) => {
  const accountId = resolveAdminAccountId(admin, key);
  if (!accountId) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, message);
  }
  return accountId;
};

/**
 * Party lines post only to their Administrative control account.
 * Missing Customers, Vendors, Transporter, or EBF account blocks the voucher.
 */
export const applyPartyControlAccounts = async (lines = []) => {
  const rows = Array.isArray(lines) ? lines : [];
  if (!rows.length) return rows;

  const plains = rows.map((line) => line?.toObject?.() || { ...line });
  const employeeIds = [
    ...new Set(
      plains
        .flatMap((line) =>
          EMPLOYEE_LINE_FIELDS.map((field) => idOfField(line, [field.key])),
        )
        .filter(Boolean),
    ),
  ];
  const [ebfEmployees, loanEmployees, advanceEmployees, legacyEbf] =
    await Promise.all([
      loadByIds(EmployeeEBFAccountModal, employeeIds),
      loadByIds(EmployeeLoanAccountModal, employeeIds),
      loadByIds(EmployeeAdvanceAccountModal, employeeIds),
      loadByIds(EBFAccountModal, employeeIds),
    ]);
  const employeeMaps = {
    EBF: ebfEmployees,
    Loan: loanEmployees,
    Advance: advanceEmployees,
  };
  const employeeLines = plains.map((line) => {
    const hits = EMPLOYEE_LINE_FIELDS.map((field) => {
      const id = idOfField(line, [field.key]);
      if (!id) return null;
      const employee =
        employeeMaps[field.key].get(id) ||
        (field.key === "EBF" ? legacyEbf.get(id) : null);
      return employee ? { ...field, id, employee } : null;
    }).filter(Boolean);
    if (!hits.length) return null;
    if (hits.length > 1) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.employeeAccountOnlyOne);
    }
    return hits[0];
  });
  const needsEmployeeAdmin = employeeLines.some(
    (hit) => hit && !idHex(hit.employee?.account),
  );
  const employeeAdmin = needsEmployeeAdmin
    ? await loadAdministrativeStrict()
    : null;
  const withEmployees = plains.map((line, index) => {
    const hit = employeeLines[index];
    if (!hit) return line;
    const name = String(hit.employee?.name || hit.key).trim();
    const next = {
      ...line,
      Account: employeeControlAccount(
        hit.employee,
        employeeAdmin,
        hit.adminKey,
        name,
      ),
      EBF: hit.key === "EBF" ? hit.id : "",
      Loan: hit.key === "Loan" ? hit.id : "",
      Advance: hit.key === "Advance" ? hit.id : "",
    };
    delete next.Client;
    delete next.vendor;
    delete next.Vendor;
    delete next.Transporter;
    delete next.transporter;
    delete next.Distrbutor;
    delete next.Distributor;
    return next;
  });

  const candidateIds = [
    ...new Set(
      withEmployees
        .flatMap((line) => [
          idOfField(line, ["Transporter", "transporter"]),
          idOfField(line, ["vendor", "Vendor"]),
          idOfField(line, ["EBF", "ebf"]),
          idOfField(line, ["Distrbutor", "Distributor", "distributor"]),
          idOfField(line, ["Client"]),
        ])
        .filter(Boolean),
    ),
  ];
  if (!candidateIds.length) return withEmployees;

  const [transporterIds, vendorIds, ebfIds, distributorIds, customerIds] =
    await Promise.all([
      loadIdSet(Transporter, candidateIds),
      loadIdSet(Vendor, candidateIds),
      loadIdSet(EBFAccountModal, candidateIds),
      loadIdSet(Distributor, candidateIds),
      loadIdSet(Customer, candidateIds),
    ]);

  const needsAdmin = withEmployees.some((line) => {
    const transporterId = idOfField(line, ["Transporter", "transporter"]);
    const vendorId = idOfField(line, ["vendor", "Vendor"]);
    const ebfId = idOfField(line, ["EBF", "ebf"]);
    const distributorId = idOfField(line, [
      "Distrbutor",
      "Distributor",
      "distributor",
    ]);
    const clientId = idOfField(line, ["Client"]);
    return (
      (transporterId && transporterIds.has(transporterId)) ||
      (vendorId && vendorIds.has(vendorId)) ||
      (ebfId && ebfIds.has(ebfId)) ||
      (distributorId && distributorIds.has(distributorId)) ||
      (clientId &&
        (transporterIds.has(clientId) ||
          vendorIds.has(clientId) ||
          distributorIds.has(clientId) ||
          customerIds.has(clientId)))
    );
  });
  if (!needsAdmin) return withEmployees;

  const admin = await loadAdministrativeStrict();

  return withEmployees.map((line) => {
    if (idOfField(line, ["EBF"]) || idOfField(line, ["Loan"]) || idOfField(line, ["Advance"])) {
      return line;
    }
    const transporterField = idOfField(line, ["Transporter", "transporter"]);
    const vendorField = idOfField(line, ["vendor", "Vendor"]);
    const ebfId = idOfField(line, ["EBF", "ebf"]);
    const distributorField = idOfField(line, [
      "Distrbutor",
      "Distributor",
      "distributor",
    ]);
    const clientId = idOfField(line, ["Client"]);

    const transporterId =
      (transporterField && transporterIds.has(transporterField) && transporterField) ||
      (clientId && transporterIds.has(clientId) && clientId) ||
      "";
    if (transporterId) {
      const next = {
        ...line,
        Transporter: transporterId,
        Account: requireControlAccount(
          admin,
          "transporter",
          labels.transporterControlAccountMissing,
        ),
      };
      if (clientId && clientId === transporterId) delete next.Client;
      return next;
    }

    const vendorId =
      (vendorField && vendorIds.has(vendorField) && vendorField) ||
      (clientId && vendorIds.has(clientId) && clientId) ||
      "";
    if (vendorId) {
      return {
        ...line,
        vendor: vendorId,
        Account: requireControlAccount(
          admin,
          "vendors",
          labels.vendorControlAccountMissing,
        ),
      };
    }

    if (ebfId && ebfIds.has(ebfId)) {
      return {
        ...line,
        EBF: ebfId,
        Account: requireControlAccount(
          admin,
          "ebfAccount",
          labels.ebfControlAccountMissing,
        ),
      };
    }

    const distributorId =
      (distributorField &&
        distributorIds.has(distributorField) &&
        distributorField) ||
      (clientId && distributorIds.has(clientId) && clientId) ||
      "";
    if (distributorId) {
      return {
        ...line,
        Distrbutor: distributorId,
        Account: requireControlAccount(
          admin,
          "customers",
          labels.customerControlAccountMissing,
        ),
      };
    }

    if (clientId && customerIds.has(clientId)) {
      return {
        ...line,
        Account: requireControlAccount(
          admin,
          "customers",
          labels.customerControlAccountMissing,
        ),
      };
    }

    return line;
  });
};
