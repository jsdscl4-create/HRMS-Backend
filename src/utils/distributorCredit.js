import { DistributorSaleOrder } from "../modules/distributor/saleOrder/saleOrder.model.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const amountOf = (doc) =>
  Number(
    doc?.Remaining ??
      doc?.RemainingAmount ??
      doc?.RemaingAmount ??
      doc?.TotalAmount ??
      0,
  ) || 0;

const invoiceDateOf = (doc) =>
  doc?.InvoiceDate || doc?.OrderDate || doc?.SalesInvoiceDate || null;

/**
 * Pending exposure: uncleared distributor sale orders (invoice module aaye to yahan plug).
 */
const findPendingDocs = async (distributorId) => {
  const docs = await DistributorSaleOrder.find({ Distrbutor: distributorId })
    .select("OrderDate TotalAmount CleareDetail")
    .lean();

  // CleareDetail empty / missing = still pending (mongoose 9 $exists cast avoid)
  return docs.filter((doc) => !String(doc?.CleareDetail || "").trim());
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
 * }}
 */
export const checkCreditLimit = async (
  dist,
  newAmount,
  orderDate = new Date(),
) => {
  newAmount = Number(newAmount) || 0;
  const creditLimit = Number(dist?.CreditLimit) || 0;
  const creditDays = Number(dist?.CreditDays) || 0;

  const pendingDocs = await findPendingDocs(dist._id);
  const pending = pendingDocs.reduce((sum, doc) => sum + amountOf(doc), 0);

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
    if (Number.isFinite(oldestDate.getTime()) && Number.isFinite(refDate.getTime())) {
      daysUsed = (refDate.getTime() - oldestDate.getTime()) / DAY_MS;
    }
  }

  const daysUsedFloor = Math.max(0, Math.floor(daysUsed));
  const remainingLimit =
    creditLimit > 0 ? Math.max(0, creditLimit - pending) : 0;
  const agingRemaining =
    creditDays > 0 ? Math.max(0, creditDays - daysUsedFloor) : 0;

  const reasons = [];

  if (creditLimit > 0 && pending + newAmount > creditLimit) {
    reasons.push(
      `Pending (${pending}) + order (${newAmount}) exceeds credit limit (${creditLimit})`,
    );
  }

  if (creditDays > 0 && oldest && daysUsed > creditDays) {
    reasons.push(
      `Oldest invoice age (${daysUsedFloor} days) exceeds credit days (${creditDays})`,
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
  };
};
