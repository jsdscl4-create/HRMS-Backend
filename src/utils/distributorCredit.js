import { DistrbutorInvoice } from "../modules/distributor/saleInvoice/saleInvoice.model.js";
import { loadPartyAdvanceBalance } from "./knockoff.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const amountOf = (doc) => Number(doc?.Remaining) || 0;

const invoiceDateOf = (doc) => doc?.InvoiceDate || null;

// CreditLimit = "advance" → advance-only customer (no credit, only unused advance)
const isAdvanceOnly = (dist) =>
  String(dist?.CreditLimit ?? "")
    .trim()
    .toLowerCase() === "advance";

/**
 * Pending exposure = distributor sale invoices Remaining (Posted)
 * Remaining $gt cast avoid (mongoose 9) — filter in memory
 */
const findPendingDocs = async (distributorId) => {
  const docs = await DistrbutorInvoice.find({
    Distrbutor: distributorId,
    PostStatus: "Posted",
  })
    .select("InvoiceDate Remaining DitributorInvoiceCode")
    .lean();

  return docs.filter((doc) => (Number(doc?.Remaining) || 0) > 0);
};

/**
 * @returns {{
 *   allowed: boolean,
 *   reasons: string[],
 *   pending: number,
 *   daysUsed: number,
 *   creditLimit: number,
 *   creditDays: number,
 *   remainingLimit: number,
 *   agingRemaining: number,
 *   advance: number,
 * }}
 */
export const checkCreditLimit = async (
  dist,
  newAmount,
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
    };
  }

  const advanceOnly = isAdvanceOnly(dist);
  const creditLimit = advanceOnly ? 0 : Number(dist.CreditLimit) || 0;
  const creditDays = advanceOnly ? 0 : Number(dist.CreditDays) || 0;

  // Unused Advance voucher balance (ClientRef2 Advance) — not net ledger.
  // Net ledger stays +ve when pending invoices > advance, so ledger < 0 is wrong here.
  const advance = Number(await loadPartyAdvanceBalance(dist._id)) || 0;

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
    };
  }

  const pendingDocs = await findPendingDocs(dist._id);
  const pending = pendingDocs.reduce((sum, doc) => sum + amountOf(doc), 0);

  // Advance-only customer: no credit, order must be covered by unused advance
  // (advance minus pending invoices). No days check.
  if (advanceOnly) {
    const available = Math.max(0, advance - pending);
    const allowed = newAmount <= available;
    return {
      allowed,
      reasons: allowed
        ? []
        : [
          `Advance customer: order (${newAmount}) exceeds available advance (${available}) = advance (${advance}) - pending (${pending})`,
        ],
      pending,
      daysUsed: 0,
      creditLimit: 0,
      creditDays: 0,
      remainingLimit: available,
      agingRemaining: 0,
      advance,
    };
  }

  let daysUsed = 0;
  let oldest = null;
  for (const doc of pendingDocs) {
    const d = invoiceDateOf(doc);
    if (!d) continue;
    const t = new Date(d).getTime();
    if (!Number.isFinite(t)) continue;
    if (!oldest || t < new Date(invoiceDateOf(oldest)).getTime()) {
      oldest = doc;
    }
  }

  if (oldest) {
    const oldestDate = new Date(invoiceDateOf(oldest));
    const refDate = new Date(orderDate);
    if (
      Number.isFinite(oldestDate.getTime()) &&
      Number.isFinite(refDate.getTime())
    ) {
      daysUsed = (refDate.getTime() - oldestDate.getTime()) / DAY_MS;
    }
  }

  const daysUsedFloor = Math.max(0, Math.floor(daysUsed));
  // Available = credit limit + unused advance − pending invoices
  const remainingLimit = Math.max(0, creditLimit + advance - pending);
  const agingRemaining =
    creditDays > 0 ? Math.max(0, creditDays - daysUsedFloor) : 0;

  const reasons = [];
  const effectiveLimit = creditLimit + advance;

  if (effectiveLimit > 0 && pending + newAmount > effectiveLimit) {
    reasons.push(
      advance > 0
        ? `Pending (${pending}) + order (${newAmount}) exceeds credit limit (${creditLimit}) + advance (${advance}) = ${effectiveLimit}`
        : `Pending (${pending}) + order (${newAmount}) exceeds credit limit (${creditLimit})`,
    );
  }

  // Uncleared invoice older than CreditDays → block process.
  if (creditDays > 0 && oldest && daysUsed > creditDays) {
    const invoiceCode = oldest.DitributorInvoiceCode || "";
    reasons.push(
      invoiceCode
        ? `Invoice ${invoiceCode} is overdue (${daysUsedFloor} days > credit days ${creditDays}) — clear it before processing new orders`
        : `Oldest uncleared invoice is overdue (${daysUsedFloor} days > credit days ${creditDays}) — clear it before processing new orders`,
    );
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    pending,
    daysUsed: daysUsedFloor,
    creditLimit,
    creditDays,
    remainingLimit,
    agingRemaining,
    advance,
  };
};