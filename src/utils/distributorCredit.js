import { DistrbutorInvoice } from "../modules/distributor/saleInvoice/saleInvoice.model.js";
import { InvoiceOpening } from "../modules/setups/openings/invoiceOpening/invoiceOpening.model.js";
import { loadClientLedger, loadPartyAdvanceBalance } from "./knockoff.js";
import mongoose from "mongoose";
import { idOf, toObjectId } from "./objectId.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** CreditLimit = "advance" → advance-only (legacy string; Number schema still safe). */
const isAdvanceOnly = (dist) =>
  String(dist?.CreditLimit ?? "")
    .trim()
    .toLowerCase() === "advance";

const round2 = (n) => Number((Number(n) || 0).toFixed(2));

const distributorIdVariants = (distributorId) => {
  const text = idOf(distributorId);
  if (!text) return [];
  const oid = toObjectId(text);
  return oid ? [text, oid] : [text];
};

/**
 * Same unpaid remaining the sale-order screen shows as Aging Amount.
 * Legacy invoices store Distrbutor as a string and PostStatus as "true"/"Send",
 * so this reads the raw collection and does not require PostStatus "Posted".
 * Remaining > 1 matches Aging (Remaining). Opening lines are included in amount.
 */
const loadUnpaidAging = async (distributorId) => {
  const ids = distributorIdVariants(distributorId);
  if (!ids.length) return { amount: 0, invoices: [] };

  const docs = await DistrbutorInvoice.collection
    .find({
      Distrbutor: { $in: ids },
      Remaining: { $gt: 1 },
    })
    .project({
      InvoiceDate: 1,
      Remaining: 1,
      DitributorInvoiceCode: 1,
    })
    .toArray();

  const invoices = docs
    .filter((doc) => (Number(doc?.Remaining) || 0) > 1)
    .map((doc) => ({
      InvoiceDate: doc.InvoiceDate,
      Remaining: Number(doc.Remaining) || 0,
      DitributorInvoiceCode: doc.DitributorInvoiceCode || "",
    }));

  let total = invoices.reduce((sum, row) => sum + row.Remaining, 0);

  const clientKeys = new Set(ids.map((id) => String(id)));
  const opening = await InvoiceOpening.findOne({
    softDelete: mongoose.trusted({ $ne: true }),
  })
    .sort({ DateStart: -1 })
    .select("InvoiceData")
    .lean();

  for (const line of opening?.InvoiceData || []) {
    if (!clientKeys.has(String(line?.Client || ""))) continue;
    const remaining =
      Number(line?.RemaingAmount ?? line?.RemainingAmount ?? 0) || 0;
    if (remaining > 1) total += remaining;
  }

  return { amount: round2(total), invoices };
};

const findUnpaidInvoices = async (distributorId) =>
  (await loadUnpaidAging(distributorId)).invoices;

/** Aging amount for the sale-order screen. */
export const distributorAgingAmount = async (distributorId) =>
  (await loadUnpaidAging(distributorId)).amount;

/** Same number the sale order screen shows: credit limit − unpaid remaining. */
export const saleOrderAvailableLimit = async (dist) => {
  if (isAdvanceOnly(dist)) return null;
  const raw = String(dist?.CreditLimit ?? "").trim();
  if (!raw) return null;
  const limit = Number(String(raw).replace(/,/g, ""));
  if (!Number.isFinite(limit) || limit <= 0) return null;

  const pending = await distributorAgingAmount(dist._id);
  return {
    limit,
    pending: round2(pending),
    available: round2(limit - pending),
  };
};

/**
 * Negative ledger adds to the available limit.
 * Ledger -60,000 and available limit 5,000 allow an order up to 65,000.
 */
export const negativeLedgerProcessRoom = async (dist, availableLimit) => {
  const ledger = Number(await loadClientLedger(dist?._id)) || 0;
  if (!(ledger < 0)) return { applies: false, ledger };
  const available = Number(availableLimit) || 0;
  return {
    applies: true,
    ledger,
    available,
    room: round2(Math.abs(ledger) + available),
  };
};

/**
 * Oldest unpaid invoice older than Credit Days.
 * Advance ledger does **not** skip this (Process always checks).
 */
export const overdueCreditInvoice = async (dist, asOfDate = new Date()) => {
  const limitDays = Number(dist?.CreditDays) || 0;
  if (!dist?._id || limitDays <= 0) return null;

  const unpaid = (await findUnpaidInvoices(dist._id))
    .filter((item) => item.InvoiceDate)
    .sort((a, b) => new Date(a.InvoiceDate) - new Date(b.InvoiceDate));
  const oldest = unpaid[0];
  if (!oldest) return null;

  const ref = new Date(asOfDate);
  const daysUsed = Math.floor(
    (ref.getTime() - new Date(oldest.InvoiceDate).getTime()) / DAY_MS,
  );
  if (!(daysUsed > limitDays)) return null;
  return {
    limitDays,
    daysUsed,
    invoice: oldest.DitributorInvoiceCode || "",
    invoiceDate: oldest.InvoiceDate,
  };
};

/**
 * Full credit gate (amount + days). Used when dist.checkCredit is on,
 * and for credit-check preview API.
 *
 * Advance source:
 * - Unused party **Credit** on ClientRef2≈Advance (`loadPartyAdvanceBalance`).
 *   Debit party lines never count (avoids Debit distributor + Credit bank
 *   inflating credit room). Net ledger can stay +ve when pending > advance,
 *   so `ledger < 0` alone is wrong for amount.
 * - Negative-ledger *process room* stays on `loadClientLedger` via
 *   `negativeLedgerProcessRoom` (old Process parity).
 */
export const checkCreditLimit = async (
  dist,
  newAmount = 0,
  orderDate = new Date(),
) => {
  newAmount = Number(newAmount) || 0;

  if (!dist) {
    return {
      allowed: true,
      reasons: [],
      pending: 0,
      daysUsed: 0,
      creditLimit: 0,
      creditDays: 0,
      remainingLimit: 0,
      agingRemaining: 0,
      advance: 0,
      ledger: 0,
    };
  }

  const advanceOnly = isAdvanceOnly(dist);
  const creditLimit = advanceOnly ? 0 : Number(dist.CreditLimit) || 0;
  const creditDays = advanceOnly ? 0 : Number(dist.CreditDays) || 0;

  const [advanceBal, ledger] = await Promise.all([
    loadPartyAdvanceBalance(dist._id),
    loadClientLedger(dist._id),
  ]);
  const advance = Number(advanceBal) || 0;
  const ledgerNum = Number(ledger) || 0;

  if (!advanceOnly && !creditLimit && !creditDays && advance <= 0) {
    return {
      allowed: true,
      reasons: [],
      pending: 0,
      daysUsed: 0,
      creditLimit,
      creditDays,
      remainingLimit: Math.max(0, creditLimit + advance),
      agingRemaining: 0,
      advance,
      ledger: ledgerNum,
    };
  }

  const unpaid = await findUnpaidInvoices(dist._id);
  const pending = await distributorAgingAmount(dist._id);

  // Advance-only: order must fit unused advance − pending (no days check)
  if (advanceOnly) {
    const available = Math.max(0, advance - pending);
    const allowed = newAmount <= available;
    return {
      allowed,
      reasons: allowed
        ? []
        : [
            `Advance customer: order ${newAmount} > available advance ${available} (advance ${advance} − pending ${pending})`,
          ],
      pending: round2(pending),
      daysUsed: 0,
      creditLimit: 0,
      creditDays: 0,
      remainingLimit: round2(available),
      agingRemaining: 0,
      advance,
      ledger: ledgerNum,
    };
  }

  const oldest = unpaid
    .filter((item) => item.InvoiceDate)
    .sort((a, b) => new Date(a.InvoiceDate) - new Date(b.InvoiceDate))[0];

  let daysUsed = 0;
  if (oldest?.InvoiceDate) {
    const oldestDate = new Date(oldest.InvoiceDate);
    const refDate = new Date(orderDate);
    if (
      Number.isFinite(oldestDate.getTime()) &&
      Number.isFinite(refDate.getTime())
    ) {
      daysUsed = Math.max(
        0,
        Math.floor((refDate.getTime() - oldestDate.getTime()) / DAY_MS),
      );
    }
  }

  /**
   * Amount (old Process + checkCredit parity):
   * - With advance balance: order ≤ advance + creditLimit
   *   (pending already gated by saleOrderAvailableLimit / process room)
   * - Without advance: pending + order ≤ creditLimit
   */
  const reasons = [];
  let amountOk = true;
  if (creditLimit > 0 && advance > 0) {
    const available = advance + creditLimit;
    amountOk = newAmount <= available;
    if (!amountOk) {
      reasons.push(
        `Amount limit exceeded (order ${newAmount} > advance ${advance} + credit limit ${creditLimit} = ${available})`,
      );
    }
  } else if (creditLimit > 0) {
    amountOk = pending + newAmount <= creditLimit;
    if (!amountOk) {
      reasons.push(
        `Amount limit exceeded (pending ${pending} + order ${newAmount} > limit ${creditLimit})`,
      );
    }
  }

  if (creditDays > 0 && oldest && daysUsed > creditDays) {
    const invoiceCode = oldest.DitributorInvoiceCode || "";
    reasons.push(
      invoiceCode
        ? `Invoice ${invoiceCode} is overdue (${daysUsed} days > credit days ${creditDays}) — clear it before processing new orders`
        : `Oldest unpaid invoice is ${daysUsed} days old (limit ${creditDays} days)`,
    );
  }

  const remainingLimit =
    advance > 0
      ? round2(Math.max(0, creditLimit + advance - pending))
      : round2(Math.max(0, creditLimit - pending));

  return {
    allowed: reasons.length === 0,
    reasons,
    pending: round2(pending),
    daysUsed,
    creditLimit,
    creditDays,
    remainingLimit,
    agingRemaining:
      creditDays > 0 ? Math.max(0, creditDays - daysUsed) : 0,
    advance,
    ledger: ledgerNum,
    oldest: oldest
      ? {
          DitributorInvoiceCode: oldest.DitributorInvoiceCode || "",
          InvoiceDate: oldest.InvoiceDate,
          Remaining: Number(oldest.Remaining) || 0,
        }
      : null,
  };
};

/**
 * Process-status gate matching old UpdateOrderStatus:
 * 1) available limit / negative-ledger room
 * 2) overdue credit days (always — advance does not skip)
 * 3) checkCreditLimit when dist.checkCredit
 */
export const assertSaleOrderProcessCredit = async (
  dist,
  orderAmount,
  orderDate = new Date(),
) => {
  const amount = Number(orderAmount) || 0;
  const availableLimit = await saleOrderAvailableLimit(dist);
  const ledgerRoom = await negativeLedgerProcessRoom(
    dist,
    availableLimit?.available,
  );

  if (ledgerRoom.applies) {
    if (amount > ledgerRoom.room + 0.001) {
      return {
        allowed: false,
        reasons: [
          `Order ${amount} is above ${ledgerRoom.room}. Negative ledger ${ledgerRoom.ledger} plus available limit ${ledgerRoom.available} = ${ledgerRoom.room}.`,
        ],
        availableLimit,
        ledgerRoom,
      };
    }
  } else if (availableLimit && availableLimit.available < 0) {
    return {
      allowed: false,
      reasons: [
        `Available limit is ${availableLimit.available}. Pending ${availableLimit.pending} is already above credit limit ${availableLimit.limit}.`,
      ],
      availableLimit,
      ledgerRoom,
    };
  }

  const overdue = await overdueCreditInvoice(dist, orderDate);
  if (overdue) {
    return {
      allowed: false,
      reasons: [
        `Credit days crossed. Oldest unpaid invoice${
          overdue.invoice ? ` ${overdue.invoice}` : ""
        } is ${overdue.daysUsed} days old (limit ${overdue.limitDays} days).`,
      ],
      availableLimit,
      ledgerRoom,
      overdue,
    };
  }

  if (dist?.checkCredit === true) {
    const check = await checkCreditLimit(dist, amount, orderDate);
    if (!check.allowed) {
      return {
        allowed: false,
        reasons: check.reasons,
        availableLimit,
        ledgerRoom,
        overdue: null,
        credit: check,
      };
    }
    return {
      allowed: true,
      reasons: [],
      availableLimit,
      ledgerRoom,
      overdue: null,
      credit: check,
    };
  }

  return {
    allowed: true,
    reasons: [],
    availableLimit,
    ledgerRoom,
    overdue: null,
  };
};
