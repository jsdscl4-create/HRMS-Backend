import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { writeActivityLog } from "../../../utils/activityLog.js";
import { getNextCode } from "../../../utils/nextCode.js";
import {
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../utils/voucherCode.js";
import {
  addChequeReceivedAmount,
  applyResolvedRemainingCuts,
  chequeBankNameOf,
  chequeUsedKnockoffOnAdd,
  isAdvanceOrUnrealized,
  isClearedStatus,
  isRollbackStatus,
  itemStatusOf,
  lineTypeOf,
  normalizeChequeWorkflowStatus,
  rawInvoiceKeyOf,
  reloadChequeTarget,
  resolveChequeInvoiceTarget,
  restoreRowsRemaining,
  unusedChequeLines,
  validateChequeInvoiceAmounts,
} from "../../../utils/customerChequeLifecycle.js";
import { money } from "../../../utils/number.js";
import { storeIdFromCustomerCheque } from "../../../utils/salesInvoiceVoucherStore.js";
import { CustomerChequeRepository } from "./customerCheque.repository.js";

const customerChequeRepository = new CustomerChequeRepository();

const todayIsoDate = () => new Date().toLocaleDateString("en-CA");

const isoDateOrEmpty = (value) => {
  const text = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : "";
};

const datedActionDate = (data, status) => {
  if (status === "Received") {
    return isoDateOrEmpty(data.RecOrRejectDate || data.Date);
  }
  if (status === "Deposit") {
    return isoDateOrEmpty(data.DepositOrReturn || data.Date);
  }
  if (status === "Clear") {
    return isoDateOrEmpty(data.VoucherDate || data.RealizeDate || data.Date);
  }
  return "";
};

const resolveChequeStatusDate = (data, status, doc) => {
  if (
    status === "Rejected" ||
    status === "Bounce" ||
    status === "Return To Customer"
  ) {
    return todayIsoDate();
  }
  if (status === "Received" || status === "Deposit" || status === "Clear") {
    const date = datedActionDate(data, status);
    if (!date) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.customerChequeActionDateRequired,
      );
    }
    return date;
  }
  return (
    isoDateOrEmpty(
      data.RealizeDate ||
        data.RecOrRejectDate ||
        data.DepositOrReturn ||
        data.Date ||
        data.VoucherDate,
    ) ||
    isoDateOrEmpty(doc.ChqDate) ||
    todayIsoDate()
  );
};

const buildGroupedFromTable = (table = [], fallbackStatus = "Pending") => {
  const map = new Map();
  for (const row of table) {
    const chq = String(row?.chq || "").trim();
    if (!chq) continue;
    if (!map.has(chq)) {
      map.set(chq, {
        chq,
        status: String(row?.status || row?.staus || fallbackStatus).trim() || "Pending",
        items: [],
        knockoffReversed: false,
      });
    }
    map.get(chq).items.push(row);
  }
  return [...map.values()];
};

const stampRow = (row, invoice, type) => {
  const bank = chequeBankNameOf(row);
  const status = normalizeChequeWorkflowStatus(row?.status || row?.staus) || "Pending";
  return {
    ...row,
    Invoice: invoice,
    Type: type || lineTypeOf(row),
    BankName: bank,
    Bank: bank,
    Amount: money(row?.Amount),
    chq: String(row?.chq || "").trim(),
    RealizeDate: String(row?.RealizeDate || "").trim(),
    status,
    staus: status,
  };
};

const normalizeDoc = async (data, userId, session) => {
  const cache = new Map();
  const resolve = async (row) => {
    const key = rawInvoiceKeyOf(row) || String(row?.invoice || "").trim();
    const type = lineTypeOf(row);
    const cacheKey = `${type}|${key}`;
    if (cache.has(cacheKey)) return cache.get(cacheKey);
    const target = await resolveChequeInvoiceTarget(key, type, session);
    const invoice =
      target.kind === "skip"
        ? target.invoice
        : target.kind === "missing"
          ? key
          : target.invoice;
    const resolvedType =
      target.kind === "opening" ? "Opening" : type || (target.kind === "sales" ? "Current" : type);
    const store =
      target.kind === "sales"
        ? target.sales?.Store
        : target.kind === "opening"
          ? target.line?.Store
          : row?.Store;
    const value = { invoice, type: resolvedType, target, store };
    cache.set(cacheKey, value);
    return value;
  };

  const table = [];
  for (const row of data.table || []) {
    const resolved = await resolve(row);
    table.push({
      ...stampRow(row, resolved.invoice, resolved.type),
      ...(resolved.store ? { Store: resolved.store } : {}),
    });
  }

  const invoiceArray = [];
  const invoiceSource =
    Array.isArray(data.invoiceArray) && data.invoiceArray.length
      ? data.invoiceArray
      : table;
  for (const row of invoiceSource) {
    const resolved = await resolve(row);
    if (isAdvanceOrUnrealized(resolved.invoice)) continue;
    invoiceArray.push({
      invoice: resolved.invoice,
      Amount: money(row.Amount ?? row.amount),
      Type: resolved.type,
    });
  }

  const groupedSource =
    Array.isArray(data.grouped) && data.grouped.length
      ? data.grouped
      : buildGroupedFromTable(table, "Pending");
  const grouped = [];
  for (const group of groupedSource) {
    const items = [];
    for (const item of group.items?.length ? group.items : table.filter((row) => String(row.chq) === String(group.chq))) {
      const resolved = await resolve(item);
      items.push({
        ...stampRow(item, resolved.invoice, resolved.type),
        ...(resolved.store ? { Store: resolved.store } : {}),
      });
    }
    grouped.push({
      ...group,
      chq: String(group.chq || "").trim(),
      status: "Pending",
      knockoffReversed: false,
      items,
    });
  }

  const code = String(data.Code1 || data.code || "").trim();
  return {
    code,
    Code1: code,
    ChqDate: data.ChqDate,
    Customer: data.Customer,
    Store:
      data.Store ||
      table.find((row) => row.Store)?.Store ||
      (await storeIdFromCustomerCheque({ table, Store: data.Store }, session)),
    status: "false",
    invoiceArray,
    table,
    grouped,
    knockoffReversed: false,
    remainingCutApplied: true,
    knockoffOnAdd: false,
    createdBy: userId,
  };
};

const assertMonthOpen = async (date, userId) => {
  const closeMonths = await customerChequeRepository.findUserCloseMonths(userId);
  if (isMonthClosed(date, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }
};

const setStatusOnDoc = (doc, status, chqFilter, extra = {}) => {
  const targetChq = chqFilter ? String(chqFilter).trim() : null;
  const nextStatus = normalizeChequeWorkflowStatus(status);

  doc.table = (doc.table || []).map((row) => {
    if (targetChq && String(row.chq || "").trim() !== targetChq) return row;
    return {
      ...row,
      status: nextStatus,
      staus: nextStatus,
      RealizeDate:
        extra.RealizeDate !== undefined ? extra.RealizeDate : row.RealizeDate || "",
    };
  });

  doc.grouped = (doc.grouped || []).map((group) => {
    if (targetChq && String(group.chq || "").trim() !== targetChq) return group;
    const next = {
      ...group,
      status: nextStatus,
      Bank: extra.Bank !== undefined ? extra.Bank : group.Bank,
      Voucher: extra.Voucher !== undefined ? extra.Voucher : group.Voucher,
      items: (group.items || []).map((item) => ({
        ...item,
        status: nextStatus,
        staus: nextStatus,
        RealizeDate:
          extra.RealizeDate !== undefined
            ? extra.RealizeDate
            : item.RealizeDate || "",
      })),
    };
    if (extra.RecOrRejectDate !== undefined) next.RecOrRejectDate = extra.RecOrRejectDate;
    if (extra.DepositOrReturn !== undefined) next.DepositOrReturn = extra.DepositOrReturn;
    return next;
  });

  const statuses = (doc.grouped || []).map((group) => group.status);
  const unique = [...new Set(statuses)];
  if (!targetChq || unique.length === 1) doc.status = unique[0] || nextStatus;
};

const getTargetGroups = (doc, chqFilter) => {
  const groups =
    Array.isArray(doc.grouped) && doc.grouped.length
      ? doc.grouped
      : buildGroupedFromTable(doc.table, doc.status);
  if (!chqFilter) return groups;
  const chq = String(chqFilter).trim();
  const matched = groups.filter((group) => String(group.chq).trim() === chq);
  if (!matched.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerChequeChqNotFound);
  }
  return matched;
};

const rowsForGroups = (doc, groups) => {
  const chqs = new Set(groups.map((group) => String(group.chq || "").trim()));
  const fromGroups = groups.flatMap((group) =>
    group.items?.length
      ? group.items
      : (doc.table || []).filter((row) => chqs.has(String(row.chq || "").trim())),
  );
  return fromGroups.length
    ? fromGroups
    : (doc.table || []).filter((row) => chqs.has(String(row.chq || "").trim()));
};

const createClearBrVoucher = async ({
  doc,
  groups,
  VoucherMainAccount,
  Account,
  VoucherDate,
  userId,
  session,
}) => {
  const items = rowsForGroups(doc, groups);
  const total = items.reduce((sum, row) => sum + money(row.Amount), 0);
  if (total <= 0) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.customerChequeClearAmountInvalid);
  }

  const chequeNos = [...new Set(groups.map((group) => group.chq))].join(", ");
  const date = isoDateOrEmpty(VoucherDate) || todayIsoDate();
  await assertMonthOpen(date, userId);

  const prefix = getReceiptMonthPrefix("BR", date);
  const lastNumber = await customerChequeRepository.findLastBrNumberForMonth(
    prefix,
    session,
  );
  const VoucherNumber = getNextReceiptVoucherNumber("BR", date, lastNumber);
  const store = await storeIdFromCustomerCheque(
    { ...doc, table: items },
    session,
  );

  return customerChequeRepository.createVoucher(
    {
      VoucherType: "BR",
      VoucherNumber,
      VoucherDate: date,
      PaidTo: chequeNos,
      Cheque: chequeNos,
      Ref: doc.Code1 || doc.code || String(doc._id),
      Type: "Cheque",
      Remarks: `Customer cheque clear - ${chequeNos}`,
      VoucherMainAccount,
      VoucharData: [
        {
          id: 1,
          Account: VoucherMainAccount,
          Debit: total,
          Credit: 0,
          store,
          Narration: `Cheque clear ${chequeNos}`,
        },
        {
          id: 2,
          Account,
          Debit: 0,
          Credit: total,
          Client: doc.Customer,
          store,
          Narration: `Cheque clear ${chequeNos}`,
          ClientRef2: chequeNos,
        },
      ],
      TotalDebit: total,
      TotalCredit: total,
      status: true,
      createdBy: userId,
    },
    session,
  );
};

const applyClearReceived = async (rows, session) => {
  for (const row of rows) {
    if (isClearedStatus(itemStatusOf(row))) continue;
    const invoice = rawInvoiceKeyOf(row);
    if (!invoice || isAdvanceOrUnrealized(invoice)) continue;
    const target = await resolveChequeInvoiceTarget(invoice, lineTypeOf(row), session);
    if (target.kind === "missing" || target.kind === "skip") continue;
    await addChequeReceivedAmount(target, money(row.Amount), session);
  }
};

const createOne = async (data, userId, session, assignedCode) => {
  const code = String(assignedCode || data.Code1 || data.code || "").trim();
  const payload = await normalizeDoc({ ...data, Code1: code, code }, userId, session);
  const resolved = await validateChequeInvoiceAmounts(payload.table, session);
  const created = await customerChequeRepository.create(payload, session);
  await applyResolvedRemainingCuts(
    resolved,
    {
      VoucherNumber: `${created.Code1 || created._id}`,
      VoucherType: "CHQ",
      VoucherDate: created.ChqDate,
      Ref: created.Code1 || "",
      writePaymentDetail: data.fromSaleInvoiceRealization === true,
    },
    session,
  );
  await writeActivityLog(
    {
      userId,
      action: "create",
      page: "Customer Cheque Received",
      refNumber: created.Code1 || "",
      responseStatus: 200,
    },
    session,
  );
  return created;
};

export const createCustomerChequeService = async (data, userId) => {
  const session = await mongoose.startSession();
  try {
    let createdId;
    await session.withTransaction(async () => {
      const lastCode = await customerChequeRepository.findLastCode1();
      const created = await createOne(
        data,
        userId,
        session,
        String(data.Code1 || data.code || "").trim() || getNextCode(lastCode),
      );
      createdId = created._id;
    });
    return customerChequeRepository.findDetailedById(createdId);
  } finally {
    session.endSession();
  }
};

export const bulkCreateCustomerChequeService = async (data, userId) => {
  const session = await mongoose.startSession();
  try {
    const createdIds = [];
    await session.withTransaction(async () => {
      let lastCode = await customerChequeRepository.findLastCode1();
      for (const item of data.customerCheques || []) {
        const provided = String(item.Code1 || item.code || "").trim();
        const code = provided || getNextCode(lastCode);
        const created = await createOne(item, userId, session, code);
        createdIds.push(created._id);
        lastCode = created.Code1;
      }
    });
    return customerChequeRepository.findDetailedByIds(createdIds);
  } finally {
    session.endSession();
  }
};

export const updateCustomerChequeStatusService = async (data, userId) => {
  const status = normalizeChequeWorkflowStatus(data.status);
  const chqFilter = data.chq ? String(data.chq).trim() : null;
  const session = await mongoose.startSession();

  try {
    let updatedId;
    await session.withTransaction(async () => {
      const found = await customerChequeRepository.findRawById(
        data.customerChequeId || data.id,
      );
      if (!found) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerChequeNotFound);
      }
      const doc = { ...found.raw };
      const targets = getTargetGroups(doc, chqFilter);
      const knockoffOnAdd = chequeUsedKnockoffOnAdd(doc, found.collection);

      for (const group of targets) {
        const current = normalizeChequeWorkflowStatus(group.status);
        if (current === status) {
          throw new AppError(
            HTTP_STATUS.BAD_REQUEST,
            labels.customerChequeStatusAlreadySet,
          );
        }
      }

      const statusDate = resolveChequeStatusDate(data, status, doc);

      if (isRollbackStatus(status)) {
        if (status === "Bounce") await assertMonthOpen(statusDate, userId);
        const rows = rowsForGroups(doc, targets);
        await restoreRowsRemaining({ rows, knockoffOnAdd, session });
        setStatusOnDoc(doc, status, chqFilter, {
          RealizeDate: data.RealizeDate || "",
          RecOrRejectDate: statusDate,
          ...(status === "Return To Customer"
            ? { DepositOrReturn: statusDate }
            : {}),
        });
      } else if (status === "Clear") {
        if (!data.VoucherMainAccount || !data.Account) {
          throw new AppError(
            HTTP_STATUS.BAD_REQUEST,
            labels.customerChequeClearAccountsRequired,
          );
        }
        for (const group of targets) {
          if (isRollbackStatus(group.status)) {
            throw new AppError(
              HTTP_STATUS.BAD_REQUEST,
              labels.customerChequeCannotClearAfterRollback,
            );
          }
        }
        const rows = rowsForGroups(doc, targets);
        if (!knockoffOnAdd) await applyClearReceived(rows, session);
        const voucher = await createClearBrVoucher({
          doc,
          groups: targets,
          VoucherMainAccount: data.VoucherMainAccount,
          Account: data.Account,
          VoucherDate: statusDate,
          userId,
          session,
        });
        setStatusOnDoc(doc, status, chqFilter, {
          Voucher: voucher._id,
          RealizeDate: statusDate,
        });
      } else {
        for (const group of targets) {
          if (isRollbackStatus(group.status) || isClearedStatus(group.status)) {
            throw new AppError(
              HTTP_STATUS.BAD_REQUEST,
              isClearedStatus(group.status)
                ? labels.customerChequeAlreadyCleared
                : labels.customerChequeCannotChangeAfterRollback,
            );
          }
        }
        setStatusOnDoc(doc, status, chqFilter, {
          RealizeDate: data.RealizeDate,
          ...(status === "Received" ? { RecOrRejectDate: statusDate } : {}),
          ...(status === "Deposit"
            ? {
                DepositOrReturn: statusDate,
                Bank: data.Bank || data.VoucherMainAccount || undefined,
              }
            : {}),
        });
      }

      await customerChequeRepository.updateRaw(
        found.collection,
        doc._id,
        {
          table: doc.table,
          grouped: doc.grouped,
          status: doc.status,
        },
        session,
      );
      await writeActivityLog(
        {
          userId,
          action: "update",
          page: "Customer Cheque Received",
          refNumber: doc.Code1 || doc.code || "",
          responseStatus: 200,
          payload: { status },
        },
        session,
      );
      updatedId = doc._id;
    });

    return customerChequeRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, labels.customerChequeVoucherExists);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteCustomerChequeService = async (customerChequeId, userId) => {
  const session = await mongoose.startSession();
  try {
    let deleted;
    await session.withTransaction(async () => {
      const found = await customerChequeRepository.findRawById(customerChequeId);
      if (!found) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerChequeNotFound);
      }
      const doc = found.raw;
      await restoreRowsRemaining({
        rows: doc.table || [],
        knockoffOnAdd: chequeUsedKnockoffOnAdd(doc, found.collection),
        session,
      });
      await customerChequeRepository.deleteRaw(found.collection, doc._id, session);
      await writeActivityLog(
        {
          userId,
          action: "delete",
          page: "Customer Cheque Received",
          refNumber: doc.Code1 || doc.code || "",
          responseStatus: 200,
        },
        session,
      );
      deleted = { _id: doc._id, Code1: doc.Code1 || doc.code || "" };
    });
    return deleted;
  } finally {
    session.endSession();
  }
};

export const updateCustomerChequeService = async (data, userId) => {
  const session = await mongoose.startSession();
  try {
    let updatedId;
    await session.withTransaction(async () => {
      const found = await customerChequeRepository.findRawById(
        data.customerChequeId || data.id,
      );
      if (!found) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerChequeNotFound);
      }
      const current = found.raw;
      const locked = (current.grouped || []).some(
        (group) =>
          isClearedStatus(group.status) || isRollbackStatus(group.status),
      );
      if (locked) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.customerChequeCannotChangeAfterRollback,
        );
      }
      await restoreRowsRemaining({
        rows: current.table || [],
        knockoffOnAdd: chequeUsedKnockoffOnAdd(current, found.collection),
        session,
      });
      const payload = await normalizeDoc(
        {
          ...data,
          Code1: current.Code1 || current.code,
          Customer: data.Customer || current.Customer,
          ChqDate: data.ChqDate || current.ChqDate,
        },
        userId,
        session,
      );
      const resolved = await validateChequeInvoiceAmounts(payload.table, session);
      await applyResolvedRemainingCuts(
        resolved,
        {
          VoucherNumber: String(current.Code1 || current.code || current._id),
          VoucherType: "CHQ",
          VoucherDate: payload.ChqDate,
        },
        session,
      );
      await customerChequeRepository.updateRaw(
        found.collection,
        current._id,
        {
          ChqDate: payload.ChqDate,
          Customer: payload.Customer,
          Store: payload.Store,
          table: payload.table,
          grouped: payload.grouped,
          invoiceArray: payload.invoiceArray,
          remainingCutApplied: true,
          knockoffOnAdd: false,
        },
        session,
      );
      updatedId = current._id;
    });
    return customerChequeRepository.findDetailedById(updatedId);
  } finally {
    session.endSession();
  }
};

export const updateCustomerChequeDateService = async (data) => {
  const found = await customerChequeRepository.findRawById(
    data.customerChequeId || data.id,
  );
  if (!found) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerChequeNotFound);
  }
  await customerChequeRepository.updateRaw(found.collection, found.raw._id, {
    ChqDate: data.ChqDate,
  });
  return customerChequeRepository.findDetailedById(found.raw._id);
};

export const customerChequeListService = async () =>
  customerChequeRepository.findAll();

export const customerChequeUnusedService = async () => unusedChequeLines();

export const customerChequeOpenInvoicesService = async (customerId) =>
  customerChequeRepository.findOpenInvoicesForCustomer(customerId);

export const customerChequeDetailService = async (customerChequeId) => {
  const doc = await customerChequeRepository.findDetailedById(customerChequeId);
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerChequeNotFound);
  }
  return doc;
};

export { reloadChequeTarget };
