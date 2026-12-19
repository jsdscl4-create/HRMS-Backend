import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import EBFAccountModal from "../model/ebfAccount.model.js";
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
  const candidateIds = [
    ...new Set(
      plains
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
  if (!candidateIds.length) return plains;

  const [transporterIds, vendorIds, ebfIds, distributorIds, customerIds] =
    await Promise.all([
      loadIdSet(Transporter, candidateIds),
      loadIdSet(Vendor, candidateIds),
      loadIdSet(EBFAccountModal, candidateIds),
      loadIdSet(Distributor, candidateIds),
      loadIdSet(Customer, candidateIds),
    ]);

  const needsAdmin = plains.some((line) => {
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
  if (!needsAdmin) return plains;

  const admin = await loadAdministrativeStrict();

  return plains.map((line) => {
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
