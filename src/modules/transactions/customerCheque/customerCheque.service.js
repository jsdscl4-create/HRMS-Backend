import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import {
  applyInvoiceKnockoff,
  buildKnockoffFromCustomerCheque,
} from "../../../utils/knockoff.js";
import { writeActivityLog } from "../../../utils/activityLog.js";
import { getNextCode } from "../../../utils/nextCode.js";
import {
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../utils/voucherCode.js";
import { CustomerChequeRepository } from "./customerCheque.repository.js";

const customerChequeRepository = new CustomerChequeRepository();

const ROLLBACK_STATUSES = new Set([
  "Rejected",
  "Return To Customer",
  "Bounce",
]);

const normalizeStatus = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (raw.toLowerCase() === "bonce") return "Bounce";
  return raw;
};

const isAdvanceOrUnrealize = (value) => {
  const ref = String(value || "")
    .trim()
    .toLowerCase();
  return ref === "advance" || ref === "unrealize";
};

const lineTypeOf = (row) =>
  String(row?.Type || row?.type || "")
    .trim();

/** Raw key from FE: Invoice | invoice | SalesFlowRef | SalesInvoice */
const rawInvoiceKeyOf = (row) =>
  String(
    row?.Invoice ??
      row?.invoice ??
      row?.SalesFlowRef ??
      row?.SalesInvoice ??
      "",
  ).trim();

/**
 * SalesFlowRef (or SalesInvoice) aaye → DB me SalesInvoice number save.
 * Target field: grouped.items.Invoice / table.Invoice (never leave SalesFlowRef).
 */
const resolveSalesInvoiceNo = async (rawKey, type, cache, session) => {
  const key = String(rawKey ?? "").trim();
  if (!key) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.customerChequeSalesInvoiceUnresolved,
    );
  }
  if (isAdvanceOrUnrealize(key)) return key;

  const kind = String(type || "")
    .trim()
    .toLowerCase();
  // Opening: Invoice number as-is (not SalesFlowRef).
  if (kind === "opening") return key;

  if (cache.has(key)) return cache.get(key);

  // Prefer SalesFlowRef match, else SalesInvoice number match.
  const invoice =
    await customerChequeRepository.findSalesInvoiceByRefOrNo(key, session);
  const salesInvoiceNo = String(invoice?.SalesInvoice || "").trim();
  if (!salesInvoiceNo) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.customerChequeSalesInvoiceUnresolved,
    );
  }
  cache.set(key, salesInvoiceNo);
  cache.set(salesInvoiceNo, salesInvoiceNo);
  return salesInvoiceNo;
};

const buildGroupedFromTable = (table = [], fallbackStatus = "Pending") => {
  const map = new Map();

  for (const row of table) {
    const chq = String(row?.chq || "").trim();
    if (!chq) continue;

    if (!map.has(chq)) {
      map.set(chq, {
        chq,
        status: String(row?.staus || fallbackStatus).trim() || "Pending",
        items: [],
        knockoffReversed: false,
      });
    }
    map.get(chq).items.push(row);
  }

  return [...map.values()];
};

const docBaseRef = (doc) => doc.Code1 || `CCR-${doc._id}`;

const chqKnockoffMeta = (doc, chq) => ({
  VoucherNumber: `${docBaseRef(doc)}-${chq}`,
  VoucherType: "CHQ",
  VoucherDate: doc.ChqDate,
  Ref: chq,
});

const normalizeDoc = async (data, userId, session) => {
  const cache = new Map();
  const status = normalizeStatus(data.status) || "Pending";

  const invoiceArray = [];
  for (const row of data.invoiceArray || []) {
    const type = lineTypeOf(row);
    const salesInvoiceNo = await resolveSalesInvoiceNo(
      rawInvoiceKeyOf(row) || row?.invoice,
      type,
      cache,
      session,
    );
    invoiceArray.push({
      ...row,
      invoice: salesInvoiceNo,
      Type: type,
    });
  }

  const table = [];
  for (const row of data.table || []) {
    const type = lineTypeOf(row);
    const salesInvoiceNo = await resolveSalesInvoiceNo(
      rawInvoiceKeyOf(row),
      type,
      cache,
      session,
    );
    table.push({
      ...row,
      Invoice: salesInvoiceNo,
      Type: type,
    });
  }

  let grouped;
  if (Array.isArray(data.grouped) && data.grouped.length) {
    grouped = [];
    for (const group of data.grouped) {
      const items = [];
      for (const item of group.items || []) {
        const type = lineTypeOf(item);
        // SalesFlowRef in → SalesInvoice number out on grouped.items.Invoice
        const salesInvoiceNo = await resolveSalesInvoiceNo(
          rawInvoiceKeyOf(item),
          type,
          cache,
          session,
        );
        items.push({
          ...item,
          Invoice: salesInvoiceNo,
          Type: type,
        });
      }
      grouped.push({
        ...group,
        status: normalizeStatus(group.status) || status,
        knockoffReversed: false,
        items,
      });
    }
  } else {
    grouped = buildGroupedFromTable(table, status);
  }

  return {
    Code1: String(data.Code1 || "").trim(),
    ChqDate: data.ChqDate,
    Customer: data.Customer,
    Store: data.Store,
    status,
    invoiceArray,
    table,
    grouped,
    knockoffReversed: false,
    createdBy: userId,
  };
};

const applyChequeKnockoff = async (doc, session) => {
  const groups =
    Array.isArray(doc.grouped) && doc.grouped.length
      ? doc.grouped
      : buildGroupedFromTable(doc.table, doc.status);

  for (const group of groups) {
    const items = group.items?.length
      ? group.items
      : (doc.table || []).filter(
          (row) => String(row.chq || "").trim() === String(group.chq).trim(),
        );
    const invoiceData = buildKnockoffFromCustomerCheque(items, []);
    if (!invoiceData.length) continue;

    await applyInvoiceKnockoff({
      invoiceData,
      meta: chqKnockoffMeta(doc, group.chq),
      reverse: false,
      session,
    });
  }
};

const reverseChequeKnockoff = async (doc, chq, session) => {
  const items = (doc.table || []).filter(
    (row) => String(row.chq || "").trim() === String(chq).trim(),
  );
  const invoiceData = buildKnockoffFromCustomerCheque(items, []);
  if (!invoiceData.length) return;

  await applyInvoiceKnockoff({
    invoiceData,
    meta: chqKnockoffMeta(doc, chq),
    reverse: true,
    session,
  });
};

const assertMonthOpen = async (date, userId) => {
  const closeMonths =
    await customerChequeRepository.findUserCloseMonths(userId);
  if (isMonthClosed(date, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }
};

/**
 * Received / Deposit / Clear (and any status update): force SalesInvoice number
 * on table + grouped.items + invoiceArray. Fixes old docs that still store SalesFlowRef.
 */
const ensureDocInvoiceNos = async (doc, session, chqFilter = null) => {
  const cache = new Map();
  const targetChq = chqFilter ? String(chqFilter).trim() : null;

  const nextInvoiceArray = [];
  for (const row of doc.invoiceArray || []) {
    const plain = row.toObject?.() || row;
    const type = lineTypeOf(plain);
    const salesInvoiceNo = await resolveSalesInvoiceNo(
      rawInvoiceKeyOf(plain) || plain.invoice,
      type,
      cache,
      session,
    );
    nextInvoiceArray.push({
      ...plain,
      invoice: salesInvoiceNo,
      Type: type || plain.Type || "",
    });
  }
  doc.invoiceArray = nextInvoiceArray;

  const nextTable = [];
  for (const row of doc.table || []) {
    const plain = row.toObject?.() || row;
    if (targetChq && String(plain.chq || "").trim() !== targetChq) {
      nextTable.push(plain);
      continue;
    }
    const type = lineTypeOf(plain);
    const salesInvoiceNo = await resolveSalesInvoiceNo(
      rawInvoiceKeyOf(plain),
      type,
      cache,
      session,
    );
    nextTable.push({
      ...plain,
      Invoice: salesInvoiceNo,
      Type: type || plain.Type || "",
    });
  }
  doc.table = nextTable;

  const nextGrouped = [];
  for (const group of doc.grouped || []) {
    const plain = group.toObject?.() || group;
    if (targetChq && String(plain.chq || "").trim() !== targetChq) {
      nextGrouped.push(plain);
      continue;
    }
    const items = [];
    for (const item of plain.items || []) {
      const itemPlain = item.toObject?.() || item;
      const type = lineTypeOf(itemPlain);
      const salesInvoiceNo = await resolveSalesInvoiceNo(
        rawInvoiceKeyOf(itemPlain),
        type,
        cache,
        session,
      );
      items.push({
        ...itemPlain,
        Invoice: salesInvoiceNo,
        Type: type || itemPlain.Type || "",
      });
    }
    nextGrouped.push({ ...plain, items });
  }
  doc.grouped = nextGrouped;
};

const todayIsoDate = () => new Date().toLocaleDateString("en-CA");

const setStatusOnDoc = (doc, status, chqFilter, extra = {}) => {
  const targetChq = chqFilter ? String(chqFilter).trim() : null;

  doc.table = (doc.table || []).map((row) => {
    const plain = row.toObject?.() || row;
    if (targetChq && String(plain.chq || "").trim() !== targetChq) return plain;
    return {
      ...plain,
      staus: status,
      RealizeDate:
        extra.RealizeDate !== undefined
          ? extra.RealizeDate
          : plain.RealizeDate || "",
    };
  });

  doc.grouped = (doc.grouped || []).map((group) => {
    const plain = group.toObject?.() || group;
    if (targetChq && String(plain.chq || "").trim() !== targetChq) {
      return plain;
    }
    const next = {
      ...plain,
      status,
      knockoffReversed:
        extra.knockoffReversed !== undefined
          ? extra.knockoffReversed
          : plain.knockoffReversed,
      Bank: extra.Bank !== undefined ? extra.Bank : plain.Bank,
      Voucher:
        extra.Voucher !== undefined ? extra.Voucher : plain.Voucher,
      items: (plain.items || []).map((item) => {
        const itemPlain = item.toObject?.() || item;
        return {
          ...itemPlain,
          staus: status,
          RealizeDate:
            extra.RealizeDate !== undefined
              ? extra.RealizeDate
              : itemPlain.RealizeDate || "",
        };
      }),
    };
    if (extra.RecOrRejectDate !== undefined) {
      next.RecOrRejectDate = extra.RecOrRejectDate;
    }
    if (extra.DepositOrReturn !== undefined) {
      next.DepositOrReturn = extra.DepositOrReturn;
    }
    return next;
  });

  if (!targetChq) {
    doc.status = status;
    if (extra.knockoffReversed !== undefined) {
      doc.knockoffReversed = extra.knockoffReversed;
    }
    if (extra.Voucher !== undefined) doc.Voucher = extra.Voucher;
  } else {
    const statuses = (doc.grouped || []).map((g) => g.status);
    const unique = [...new Set(statuses)];
    if (unique.length === 1) doc.status = unique[0];
  }
};

const getTargetGroups = (doc, chqFilter) => {
  const groups =
    Array.isArray(doc.grouped) && doc.grouped.length
      ? doc.grouped.map((g) => g.toObject?.() || g)
      : buildGroupedFromTable(doc.table, doc.status);

  if (!chqFilter) return groups;
  const chq = String(chqFilter).trim();
  const matched = groups.filter((g) => String(g.chq).trim() === chq);
  if (!matched.length) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.customerChequeChqNotFound,
    );
  }
  return matched;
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
  const items = groups.flatMap((g) => {
    if (g.items?.length) return g.items;
    return (doc.table || []).filter(
      (row) => String(row.chq || "").trim() === String(g.chq).trim(),
    );
  });

  const total = items.reduce((sum, row) => sum + (Number(row.Amount) || 0), 0);
  if (total <= 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.customerChequeClearAmountInvalid,
    );
  }

  const chequeNos = [...new Set(groups.map((g) => g.chq))].join(", ");
  const date = VoucherDate || doc.ChqDate;

  await assertMonthOpen(date, userId);

  const prefix = getReceiptMonthPrefix("BR", date);
  const lastNumber =
    await customerChequeRepository.findLastBrNumberForMonth(prefix, session);
  const VoucherNumber = getNextReceiptVoucherNumber("BR", date, lastNumber);

  return await customerChequeRepository.createVoucher(
    {
      VoucherType: "BR",
      VoucherNumber,
      VoucherDate: date,
      PaidTo: chequeNos,
      Cheque: chequeNos,
      Ref: doc.Code1 || String(doc._id),
      Type: "Cheque",
      Remarks: `Customer cheque clear - ${chequeNos}`,
      VoucherMainAccount,
      VoucharData: [
        {
          id: 1,
          Account: VoucherMainAccount,
          Debit: total,
          Credit: 0,
          Client: doc.Customer,
          store: doc.Store,
          Narration: `Cheque clear ${chequeNos}`,
        },
        {
          id: 2,
          Account,
          Debit: 0,
          Credit: total,
          Client: doc.Customer,
          store: doc.Store,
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

export const createCustomerChequeService = async (data, userId) => {
  const session = await mongoose.startSession();
  try {
    let createdId;
    await session.withTransaction(async () => {
      const lastCode =
        await customerChequeRepository.findLastCode1(session);
      const payload = await normalizeDoc(
        {
          ...data,
          Code1: String(data.Code1 || "").trim() || getNextCode(lastCode),
        },
        userId,
        session,
      );
      const created = await customerChequeRepository.create(payload, session);
      await applyChequeKnockoff(created, session);
      await writeActivityLog(
        {
          userId,
          action: "create",
          page: "Customer Cheque Received",
          refNumber: created.Code1 || created.ChqNo || "",
          responseStatus: 200,
        },
        session,
      );
      createdId = created._id;
    });
    return await customerChequeRepository.findDetailedById(createdId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const bulkCreateCustomerChequeService = async (data, userId) => {
  const { customerCheques } = data;
  const session = await mongoose.startSession();
  try {
    let createdIds = [];
    await session.withTransaction(async () => {
      let lastCode = await customerChequeRepository.findLastCode1(session);
      const docs = [];
      for (const item of customerCheques) {
        const provided = String(item.Code1 || "").trim();
        if (!provided) lastCode = getNextCode(lastCode);
        docs.push(
          await normalizeDoc(
            { ...item, Code1: provided || lastCode },
            userId,
            session,
          ),
        );
      }
      const created = await customerChequeRepository.createMany(docs, session);
      for (const doc of created) {
        await applyChequeKnockoff(doc, session);
        await writeActivityLog(
          {
            userId,
            action: "create",
            page: "Customer Cheque Received",
            refNumber: doc.Code1 || doc.ChqNo || "",
            responseStatus: 200,
          },
          session,
        );
      }
      createdIds = created.map((d) => d._id);
    });
    return await customerChequeRepository.findDetailedByIds(createdIds);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateCustomerChequeStatusService = async (data, userId) => {
  const status = normalizeStatus(data.status);
  const chqFilter = data.chq ? String(data.chq).trim() : null;
  const session = await mongoose.startSession();

  try {
    let updatedId;
    await session.withTransaction(async () => {
      const doc = await customerChequeRepository.findById(
        data.customerChequeId,
        session,
      );
      if (!doc) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.customerChequeNotFound,
        );
      }

      // Received / Deposit / Clear / rollback — always persist SalesInvoice no
      await ensureDocInvoiceNos(doc, session, chqFilter);

      const targets = getTargetGroups(doc, chqFilter);

      for (const group of targets) {
        if (String(group.status) === status) {
          throw new AppError(
            HTTP_STATUS.BAD_REQUEST,
            labels.customerChequeStatusAlreadySet,
          );
        }
        if (group.status === "Clear" && group.Voucher) {
          throw new AppError(
            HTTP_STATUS.BAD_REQUEST,
            labels.customerChequeAlreadyCleared,
          );
        }
      }

      if (ROLLBACK_STATUSES.has(status)) {
        for (const group of targets) {
          if (group.knockoffReversed) continue;
          if (group.status === "Clear") {
            throw new AppError(
              HTTP_STATUS.BAD_REQUEST,
              labels.customerChequeAlreadyCleared,
            );
          }
          await reverseChequeKnockoff(doc, group.chq, session);
        }
        const rollbackDate =
          data.RealizeDate ||
          data.RecOrRejectDate ||
          doc.ChqDate ||
          todayIsoDate();
        setStatusOnDoc(doc, status, chqFilter, {
          knockoffReversed: true,
          RealizeDate: data.RealizeDate || "",
          ...(status === "Rejected"
            ? { RecOrRejectDate: rollbackDate }
            : {}),
          ...(status === "Return To Customer"
            ? {
                RecOrRejectDate: rollbackDate,
                DepositOrReturn: rollbackDate,
              }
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
          if (group.knockoffReversed || ROLLBACK_STATUSES.has(group.status)) {
            throw new AppError(
              HTTP_STATUS.BAD_REQUEST,
              labels.customerChequeCannotClearAfterRollback,
            );
          }
        }

        const voucher = await createClearBrVoucher({
          doc,
          groups: targets,
          VoucherMainAccount: data.VoucherMainAccount,
          Account: data.Account,
          VoucherDate: data.VoucherDate,
          userId,
          session,
        });

        setStatusOnDoc(doc, status, chqFilter, {
          Voucher: voucher._id,
          RealizeDate: data.RealizeDate || data.VoucherDate || doc.ChqDate,
        });
      } else {
        // Pending / Received / Deposit — status only
        for (const group of targets) {
          if (ROLLBACK_STATUSES.has(group.status) || group.knockoffReversed) {
            throw new AppError(
              HTTP_STATUS.BAD_REQUEST,
              labels.customerChequeCannotChangeAfterRollback,
            );
          }
          if (group.status === "Clear") {
            throw new AppError(
              HTTP_STATUS.BAD_REQUEST,
              labels.customerChequeAlreadyCleared,
            );
          }
        }
        const statusDate =
          data.RealizeDate ||
          data.RecOrRejectDate ||
          data.DepositOrReturn ||
          doc.ChqDate ||
          todayIsoDate();
        setStatusOnDoc(doc, status, chqFilter, {
          RealizeDate: data.RealizeDate,
          ...(status === "Received" || status === "Rejected"
            ? { RecOrRejectDate: statusDate }
            : {}),
          ...(status === "Deposit" || status === "Return To Customer"
            ? {
                DepositOrReturn: statusDate,
                ...(status === "Deposit"
                  ? {
                      Bank:
                        data.Bank || data.VoucherMainAccount || undefined,
                    }
                  : {}),
              }
            : {}),
        });
      }

      await customerChequeRepository.save(doc, session);
      await writeActivityLog(
        {
          userId,
          action: "update",
          page: "Customer Cheque Received",
          refNumber: doc.Code1 || doc.ChqNo || "",
          responseStatus: 200,
          payload: { status },
        },
        session,
      );
      updatedId = doc._id;
    });

    return await customerChequeRepository.findDetailedById(updatedId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.customerChequeVoucherExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const customerChequeListService = async () =>
  customerChequeRepository.findAll();

export const customerChequeDetailService = async (customerChequeId) => {
  const doc =
    await customerChequeRepository.findDetailedById(customerChequeId);
  if (!doc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerChequeNotFound);
  }
  return doc;
};
