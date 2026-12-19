import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { PurchaseInvoice } from "../modules/transactions/purchaseInovice/purchaseInvoice.model.js";
import { PurchaseReturn } from "../modules/transactions/purchaseReturn/purchaseReturn.model.js";
import { Rc } from "../modules/transactions/rc/rc.model.js";
import { SalesInvoice } from "../modules/transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../modules/transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import { StockAdjustment } from "../modules/transactions/stockAdjustment/stockAdjustment.model.js";
import { StockReplacement } from "../modules/transactions/stockReplacement/stockReplacement.model.js";
import { InventoryTransferIn } from "../modules/transactions/transferIn/transferIn.model.js";
import { InventoryTransferOut } from "../modules/transactions/transferOut/transferOut.model.js";

const SOURCES = [
  { model: SalesInvoice, name: "Sales Invoice" },
  { model: SalesInvoiceReturn, name: "Sales Invoice Return" },
  { model: PurchaseInvoice, name: "Purchase Invoice" },
  { model: PurchaseReturn, name: "Purchase Return" },
  { model: Rc, name: "RC" },
  { model: InventoryTransferIn, name: "Transfer In" },
  { model: InventoryTransferOut, name: "Transfer Out" },
  { model: StockAdjustment, name: "Stock Adjustment" },
  { model: StockReplacement, name: "Stock Replacement" },
];

/** Same padding the purchase-invoice form uses for RcCode / RCNumber. */
const rcCodeKey = (code) => {
  const text = String(code ?? "").trim();
  const digits = text.replace(/\D/g, "");
  if (!digits) return text;
  return digits.padStart(6, "0");
};

/**
 * SalesFlowRef app-wide unique (saari transactions me).
 * A purchase invoice raised from an RC may keep that RC's SalesFlowRef.
 * @param {string} salesFlowRef
 * @param {{ excludeId?: string, session?: import("mongoose").ClientSession, allowEmpty?: boolean, linkedRcCode?: string }} [options]
 */
export const assertSalesFlowRefUnique = async (salesFlowRef, options = {}) => {
  const ref = String(salesFlowRef || "").trim();
  if (!ref) {
    if (options.allowEmpty) return;
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.salesFlowRefRequired,
    );
  }

  const excludeId = options.excludeId
    ? String(options.excludeId)
    : null;
  const session = options.session ?? null;
  const linkedRcCode = rcCodeKey(options.linkedRcCode);

  for (const { model, name } of SOURCES) {
    const filter = { SalesFlowRef: ref };
    if (excludeId) {
      filter._id = { $ne: excludeId };
    }

    const existing = await model
      .findOne(filter)
      .select(name === "RC" ? "_id RcCode" : "_id")
      .session(session)
      .lean();

    if (!existing) continue;

    if (
      name === "RC" &&
      linkedRcCode &&
      rcCodeKey(existing.RcCode) === linkedRcCode
    ) {
      continue;
    }

    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.salesFlowRefAlreadyExists} (${name})`,
    );
  }
};

const REF_CHUNK = 500;

/** Bulk: har SalesFlowRef DB me unique ho (chunked $in, N+1 queries nahi). */
export const assertSalesFlowRefsUnique = async (refs = [], options = {}) => {
  const unique = [];
  const seen = new Set();
  for (const value of refs) {
    const ref = String(value || "").trim();
    if (!ref) {
      if (options.allowEmpty) continue;
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.salesFlowRefRequired,
      );
    }
    if (seen.has(ref)) continue;
    seen.add(ref);
    unique.push(ref);
  }
  if (!unique.length) return;

  const session = options.session ?? null;
  for (const { model, name } of SOURCES) {
    for (let i = 0; i < unique.length; i += REF_CHUNK) {
      const slice = unique.slice(i, i + REF_CHUNK);
      const existing = await model
        .find({ SalesFlowRef: { $in: slice } })
        .select("SalesFlowRef RcCode")
        .session(session)
        .lean();
      if (existing.length) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          `${labels.salesFlowRefAlreadyExists} (${name})`,
        );
      }
    }
  }
};

/** bulk payload me duplicate SalesFlowRef check */
export const assertSalesFlowRefsUniqueInList = (refs = []) => {
  const seen = new Set();
  for (const value of refs) {
    const ref = String(value || "").trim();
    if (!ref) continue;
    if (seen.has(ref)) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        `${labels.salesFlowRefAlreadyExists}: ${ref}`,
      );
    }
    seen.add(ref);
  }
};
