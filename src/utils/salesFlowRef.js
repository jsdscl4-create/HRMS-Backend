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

/**
 * SalesFlowRef app-wide unique (saari transactions me)
 * @param {string} salesFlowRef
 * @param {{ excludeId?: string, session?: import("mongoose").ClientSession, allowEmpty?: boolean }} [options]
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

  for (const { model, name } of SOURCES) {
    const filter = { SalesFlowRef: ref };
    if (excludeId) {
      filter._id = { $ne: excludeId };
    }

    const existing = await model
      .findOne(filter)
      .select("_id")
      .session(session)
      .lean();

    if (existing) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        `${labels.salesFlowRefAlreadyExists} (${name})`,
      );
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
