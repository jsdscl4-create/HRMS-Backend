import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { ClientOpening } from "../../../setups/openings/clientOpening/clientOpening.model.js";
import { CUSTOMER_CHEQUE_COLLECTIONS } from "../../../../utils/customerChequeLifecycle.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import {
  idMatchList,
  objectIdIn,
  toObjectId,
} from "../../../../utils/objectId.js";

const dayStart = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
};

/** Next calendar day (YYYY-MM-DD) — exclusive upper bound for date filters. */
const nextDay = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + 1);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

/**
 * Legacy JS-ERP stores VoucherDate as YYYY-MM-DD string (sometimes with time);
 * HRMS schema uses Date. Use half-open [from, to+1) so end-day timed strings
 * like "2026-06-30T00:00:00.000Z" are included when toDay is 2026-06-30.
 */
export const voucherDateRange = (fromDay, toDay) => {
  const clauses = [];
  if (fromDay && toDay) {
    const toExclusive = nextDay(toDay);
    clauses.push({
      VoucherDate: { $gte: String(fromDay), $lt: String(toExclusive) },
    });
    clauses.push({
      VoucherDate: { $gte: dayStart(fromDay), $lt: dayStart(toExclusive) },
    });
  } else if (fromDay) {
    clauses.push({ VoucherDate: { $gte: String(fromDay) } });
    clauses.push({ VoucherDate: { $gte: dayStart(fromDay) } });
  } else if (toDay) {
    const toExclusive = nextDay(toDay);
    clauses.push({ VoucherDate: { $lt: String(toExclusive) } });
    clauses.push({ VoucherDate: { $lt: dayStart(toExclusive) } });
  }
  return clauses.length ? { $or: clauses } : {};
};

const partyRefVariants = (clientId) => {
  if (!clientId) return null;
  const hex = String(clientId).trim();
  const oid = toObjectId(hex);
  const refs = [];
  if (oid) refs.push(oid);
  if (hex) refs.push(hex);
  return refs.length ? refs : null;
};

/** Old ClientlLager only matched VoucharData.Client (id as query string). */
const partyLineFilter = (clientId) => {
  if (!clientId) {
    return {
      "VoucharData.Client": { $exists: true, $ne: null },
    };
  }
  const refs = partyRefVariants(clientId);
  if (!refs) return null;
  return { "VoucharData.Client": { $in: refs } };
};

const voucherProjection = {
  VoucherType: 1,
  VoucherNumber: 1,
  VoucherDate: 1,
  Ref: 1,
  Cheque: 1,
  ChequeNumber: 1,
  ChequeBook: 1,
  ChequeDate: 1,
  Remarks: 1,
  PaidTo: 1,
  PaidFor: 1,
  Type: 1,
  VoucharData: 1,
  status: 1,
  createdAt: 1,
};

export class ClientLedgerRepository {
  async findCustomerById(clientId) {
    const id = toObjectId(clientId);
    if (!id) return null;
    return Customer.findOne({ _id: id, ...notDeleted })
      .select("code CutomerName phone email Address SalesFlowRef Status City")
      .lean();
  }

  async findCustomersByIds(clientIds) {
    const inFilter = objectIdIn(clientIds);
    if (!inFilter) return [];
    return Customer.find({ _id: inFilter, ...notDeleted })
      .select("code CutomerName phone email Address SalesFlowRef Status City")
      .lean();
  }

  async findDistributorById(clientId) {
    const id = toObjectId(clientId);
    if (!id) return null;
    return Distributor.findOne({ _id: id, ...notDeleted })
      .select(
        "DistrbutorSystemCode DistrbutorName OldCode MobilePhoneNo PrimaryEmail Address1 Address2 City Status",
      )
      .lean();
  }

  async findDistributorsByIds(clientIds) {
    const inFilter = objectIdIn(clientIds);
    if (!inFilter) return [];
    return Distributor.find({ _id: inFilter, ...notDeleted })
      .select(
        "DistrbutorSystemCode DistrbutorName OldCode MobilePhoneNo PrimaryEmail Address1 Address2 City Status",
      )
      .lean();
  }

  async findPartyById(clientId) {
    const customer = await this.findCustomerById(clientId);
    if (customer) return { kind: "customer", doc: customer };
    const distributor = await this.findDistributorById(clientId);
    if (distributor) return { kind: "distributor", doc: distributor };
    return null;
  }

  async findAccountsByIds(accountIds) {
    const ids = idMatchList(accountIds);
    if (!ids.length) return [];
    return ChartOfAccount.find({
      _id: mongoose.trusted({ $in: ids }),
      ...notDeleted,
    })
      .select("AccountName AccountCode")
      .lean();
  }

  /**
   * Old: DateStart ≤ startDate AND DateEnd ≥ startDate.
   * Fallback: latest DateStart ≤ startDate (if DateEnd missing/wrong).
   */
  async findOpeningForStart(startDate) {
    const day = String(startDate);
    const covering = await ClientOpening.findOne({
      ...notDeleted,
      DateStart: mongoose.trusted({ $lte: day }),
      DateEnd: mongoose.trusted({ $gte: day }),
    })
      .sort({ DateStart: -1 })
      .lean();
    if (covering) return covering;

    return ClientOpening.findOne({
      ...notDeleted,
      DateStart: mongoose.trusted({ $lte: day }),
    })
      .sort({ DateStart: -1 })
      .lean();
  }

  /**
   * Same window as old ClientlLager (no status filter).
   * fromDay/toDay inclusive as YYYY-MM-DD.
   */
  async findClientVouchers({ clientId, dateFrom, dateTo }) {
    const party = partyLineFilter(clientId);
    if (clientId && !party) return [];

    const filter = {
      ...party,
      ...voucherDateRange(dateFrom, dateTo),
    };

    return Voucher.collection
      .find(filter)
      .project(voucherProjection)
      .sort({ VoucherDate: 1, createdAt: 1, VoucherNumber: 1 })
      .toArray();
  }

  /**
   * Opening movement: VoucherDate ∈ [openingStart, dayBefore(startDate)]
   * (old: $gte nextDate, $lte before).
   */
  async findClientVouchersBefore({ clientId, asOnDate, openingStart }) {
    if (!asOnDate) return [];
    return this.findClientVouchers({
      clientId,
      dateFrom: openingStart || undefined,
      dateTo: asOnDate,
    });
  }

  async findDistributorInvoicesByCodes(codes = []) {
    const list = [...new Set(codes.map((c) => String(c || "").trim()).filter(Boolean))];
    if (!list.length) return [];
    return DistrbutorInvoice.find({
      DitributorInvoiceCode: mongoose.trusted({ $in: list }),
    })
      .select("DitributorInvoiceCode InvoiceDate")
      .lean();
  }

  async findSalesInvoicesByNumbers(numbers = []) {
    const list = [
      ...new Set(numbers.map((n) => String(n || "").trim()).filter(Boolean)),
    ];
    if (!list.length) return [];
    return SalesInvoice.find({
      $or: [
        { SalesInvoice: mongoose.trusted({ $in: list }) },
        { SalesFlowRef: mongoose.trusted({ $in: list }) },
      ],
    })
      .select("SalesInvoice SalesInvoiceDate SalesFlowRef")
      .lean();
  }

  async findCustomerChequesByCodes(codes = []) {
    const list = [
      ...new Set(codes.map((c) => String(c || "").trim()).filter(Boolean)),
    ];
    if (!list.length) return [];
    const match = {
      $or: [{ Code1: { $in: list } }, { code: { $in: list } }],
    };
    const rows = [];
    for (const name of CUSTOMER_CHEQUE_COLLECTIONS) {
      const found = await mongoose.connection.db
        .collection(name)
        .find(match)
        .project({ Code1: 1, code: 1, table: 1, grouped: 1 })
        .toArray();
      rows.push(...found);
    }
    return rows;
  }
}
