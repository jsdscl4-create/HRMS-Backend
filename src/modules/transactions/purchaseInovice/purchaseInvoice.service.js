import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { buildPurchaseInvoiceCodes } from "../../../utils/purchaseInvoiceCode.js";
import { isRcPosted } from "../../../utils/stock.js";
import { addStockForLines } from "../../../utils/stockApply.js";
import { productIdFromRow as productIdOf } from "../../../utils/objectId.js";
import { assertSalesFlowRefUnique } from "../../../utils/salesFlowRef.js";
import { writeActivityLog } from "../../../utils/activityLog.js";
import { loadAdministrativeStrict } from "../../../utils/assertAdminVoucherAccounts.js";
import { buildPurchaseInvoiceVoucher } from "../../../utils/buildPurchaseInvoiceVoucher.js";
import { buildPurchaseVoucherNumber } from "../../../utils/voucherCode.js";
import { toKarachiYmd } from "../../../utils/date.js";
import { loadUserAccess } from "../../../utils/userAccess.js";
import { Rc } from "../rc/rc.model.js";
import { PurchaseInvoiceRepository } from "./purchaseInvoice.repository.js";

const purchaseInvoiceRepository = new PurchaseInvoiceRepository();

const loadProductMap = async (rows) => {
  const productIds = [...new Set(rows.map(productIdOf).filter(Boolean))];
  const products = await purchaseInvoiceRepository.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcProductNotFound);
  }
  return new Map(products.map((p) => [String(p._id), p]));
};

const applyInvoiceStock = async (rows, Store, Location, productMap, session) => {
  await addStockForLines(rows, productMap, { Store, Location }, {
    session,
    productIdFromRow: productIdOf,
  });
};

/** Dropdown may send 000001 while RC docs store 01 / 1 / 000001. */
const rcCodeVariants = (code) => {
  const text = String(code ?? "").trim();
  if (!text) return [];
  const digits = text.replace(/\D/g, "");
  const variants = new Set([text]);
  if (digits) {
    const stripped = digits.replace(/^0+/, "") || "0";
    variants.add(digits);
    variants.add(stripped);
    for (let len = 1; len <= 6; len += 1) {
      variants.add(stripped.padStart(len, "0"));
      variants.add(digits.padStart(len, "0"));
    }
  }
  return [...variants];
};

/** Resolve linked RC by RcCode variants, zero-padded regex, or SalesFlowRef. */
const findLinkedRc = async (invoice, session) => {
  const rcNumber = String(invoice?.RCNumber ?? "").trim();
  const salesFlowRef = String(invoice?.SalesFlowRef ?? "").trim();
  const codes = rcCodeVariants(rcNumber);
  const or = [];
  if (codes.length) or.push({ RcCode: { $in: codes } });
  const digits = rcNumber.replace(/\D/g, "");
  const stripped = digits.replace(/^0+/, "") || "";
  if (stripped && /^\d+$/.test(stripped)) {
    or.push({ RcCode: new RegExp(`^0*${stripped}$`) });
  }
  if (salesFlowRef) or.push({ SalesFlowRef: salesFlowRef });
  if (!or.length) return null;

  return Rc.findOne({ $or: or })
    .select("_id RcCode SalesFlowRef PostStatus RcDate")
    .session(session ?? null)
    .lean();
};

const isBossUserId = async (userId) => {
  if (!userId) return false;
  const access = await loadUserAccess(userId);
  return access?.isBoss === true;
};

/** Non-boss RC invoices always take PurchaseInvoiceDate from the linked RC. */
const resolvePurchaseInvoiceDate = async (fields, userId, session) => {
  const clientDate = fields.PurchaseInvoiceDate;
  const linkedToRc =
    fields.Type === "RC" || Boolean(String(fields.RCNumber ?? "").trim());
  if (!linkedToRc) return clientDate;
  if (await isBossUserId(userId)) return clientDate;

  const linkedRc = await findLinkedRc(fields, session);
  if (!linkedRc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcNotFound);
  }
  return toKarachiYmd(linkedRc.RcDate) || linkedRc.RcDate || clientDate;
};

const setRcPostStatusById = async (rcId, status, session) => {
  if (!rcId) return;
  const result = await Rc.collection.updateOne(
    { _id: rcId },
    { $set: { PostStatus: status } },
    { session },
  );
  if (!result.matchedCount) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcNotFound);
  }
};

export const createPurchaseInvoiceService = async (data, userId) => {
  await assertSalesFlowRefUnique(data.SalesFlowRef, {
    linkedRcCode: data.RCNumber,
  });
  const vendor = await purchaseInvoiceRepository.findVendorById(data.Vendor);
  if (!vendor) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);
  }

  const rcNumber = String(data.RCNumber ?? "").trim();
  if (rcNumber) {
    const existingRc = await purchaseInvoiceRepository.findByRCNumber(rcNumber);
    if (existingRc) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.purchaseInvoiceRCNumberExists,
      );
    }
  }

  // frontend Type directly: "Invoice" → stock add, "RC" → no stock
  const productMap =
    data.Type === "Invoice"
      ? await loadProductMap(data.PurchaseData)
      : null;

  const purchaseInvoiceDate = await resolvePurchaseInvoiceDate(data, userId);

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const lastInvoiceCode =
        await purchaseInvoiceRepository.findLastInvoiceCode(
          data.Vendor,
          session,
        );
      const codes = buildPurchaseInvoiceCodes(vendor.code, lastInvoiceCode);
      // VoucherRef/RCNumber khali ho to field hi na likho (null unique index peet'ta hai)
      const payload = {
        ...data,
        ...codes,
        PurchaseInvoiceDate: purchaseInvoiceDate,
        PostStatus: isRcPosted(data.PostStatus),
      };
      if (!String(payload.VoucherRef ?? "").trim()) delete payload.VoucherRef;
      if (!String(payload.RCNumber ?? "").trim()) delete payload.RCNumber;

      created = await purchaseInvoiceRepository.create(
        payload,
        userId,
        session,
      );

      if (data.Type === "Invoice") {
        await applyInvoiceStock(
          data.PurchaseData,
          data.Store,
          data.Location,
          productMap,
          session,
        );
      }

      await writeActivityLog(
        {
          userId,
          action: "create",
          page: "Purchase",
          refNumber:
            created.PurchaseInvoice ||
            created.SalesFlowRef ||
            created.RCNumber ||
            "",
          responseStatus: 200,
        },
        session,
      );
    });

    return await purchaseInvoiceRepository.findDetailedById(created._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.purchaseInvoiceAlreadyExists || "Purchase invoice already exists",
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const updatePurchaseInvoiceService = async (data, userId) => {
  const { purchaseInvoiceId, ...fields } = data;
  const existing = await purchaseInvoiceRepository.findById(purchaseInvoiceId);
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseInvoiceNotFound);
  }
  if (isRcPosted(existing.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.purchaseInvoiceCannotUpdatePosted,
    );
  }

  if (
    fields.SalesFlowRef !== undefined &&
    String(fields.SalesFlowRef).trim() !==
    String(existing.SalesFlowRef || "").trim()
  ) {
    await assertSalesFlowRefUnique(fields.SalesFlowRef, {
      excludeId: purchaseInvoiceId,
      linkedRcCode: fields.RCNumber,
    });
  }

  const vendor = await purchaseInvoiceRepository.findVendorById(fields.Vendor);
  if (!vendor) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);
  }

  const rcNumber = String(fields.RCNumber ?? "").trim();
  if (rcNumber) {
    const existingRc = await purchaseInvoiceRepository.findByRCNumber(
      rcNumber,
      purchaseInvoiceId,
    );
    if (existingRc) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.purchaseInvoiceRCNumberExists,
      );
    }
  }

  // update = sirf stock ADD jab Type Invoice; codes change nahi
  const productMap =
    fields.Type === "Invoice"
      ? await loadProductMap(fields.PurchaseData)
      : null;

  const purchaseInvoiceDate = await resolvePurchaseInvoiceDate(
    {
      ...fields,
      Type: fields.Type ?? existing.Type,
      RCNumber: fields.RCNumber ?? existing.RCNumber,
      SalesFlowRef: fields.SalesFlowRef ?? existing.SalesFlowRef,
    },
    userId,
  );

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (fields.Type === "Invoice") {
        await applyInvoiceStock(
          fields.PurchaseData,
          fields.Store,
          fields.Location,
          productMap,
          session,
        );
      }

      await purchaseInvoiceRepository.updateById(
        purchaseInvoiceId,
        {
          Vendor: fields.Vendor,
          Store: fields.Store,
          Location: fields.Location,
          PurchaseInvoiceDate: purchaseInvoiceDate,
          SalesFlowRef: fields.SalesFlowRef,
          PurchaseData: fields.PurchaseData,
          TotalAmount: fields.TotalAmount,
          AdvanceTax: fields.AdvanceTax,
          Discount: fields.Discount,
          Type: fields.Type,
          RCNumber: rcNumber || undefined,
          GST: fields.GST,
          InvoiceRef: fields.InvoiceRef,
          PostStatus: false,
        },
        session,
      );

      await writeActivityLog(
        {
          userId,
          action: "update",
          page: "Purchase",
          refNumber:
            existing.PurchaseInvoice ||
            existing.SalesFlowRef ||
            existing.RCNumber ||
            "",
          responseStatus: 200,
        },
        session,
      );
    });

    return await purchaseInvoiceRepository.findDetailedById(purchaseInvoiceId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.purchaseInvoiceAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const postPurchaseInvoiceService = async (data, userId) => {
  const invoice = await purchaseInvoiceRepository.findById(
    data.purchaseInvoiceId,
  );
  if (!invoice) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseInvoiceNotFound);
  }
  if (isRcPosted(invoice.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.purchaseInvoiceAlreadyPosted,
    );
  }
  const closeMonths =
    await purchaseInvoiceRepository.findUserCloseMonths(userId);
  if (isMonthClosed(invoice.PurchaseInvoiceDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }
  const VoucherNumber = buildPurchaseVoucherNumber(invoice.PurchaseInvoice);
  const needsRc =
    String(invoice.Type || "").trim() === "RC" ||
    Boolean(String(invoice.RCNumber ?? "").trim());

  // Resolve RC before voucher write — standalone Mongo does not roll back,
  // so a failed RC lookup used to leave orphan PR vouchers in DB.
  const linkedRc = needsRc ? await findLinkedRc(invoice) : null;
  if (needsRc && !linkedRc) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcNotFound);
  }

  // Server rebuilds voucher from Administrative — FE lines cannot bypass missing GST/etc.
  const admin = await loadAdministrativeStrict();
  const built = buildPurchaseInvoiceVoucher(invoice, admin);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const voucherPayload = {
        VoucherType: "PR",
        VoucherNumber,
        VoucherDate: invoice.PurchaseInvoiceDate,
        Ref: invoice.PurchaseInvoice,
        Type: invoice.Type,
        VoucharData: built.VoucharData,
        VoucherMainAccount: built.VoucherMainAccount,
        TotalDebit: built.TotalDebit,
        TotalCredit: built.TotalCredit,
        Remarks: built.Remarks || data.Remarks,
        status: true,
        createdBy: userId,
      };

      const existingVoucher =
        await purchaseInvoiceRepository.findVoucherByNumber(VoucherNumber);
      if (existingVoucher?._id) {
        // Recover from a previous failed post that already inserted the voucher.
        await purchaseInvoiceRepository.updateVoucherByNumber(
          VoucherNumber,
          voucherPayload,
          session,
        );
      } else {
        await purchaseInvoiceRepository.createVoucher(voucherPayload, session);
      }

      if (linkedRc?._id) {
        await setRcPostStatusById(linkedRc._id, "Invoice", session);
      }

      await purchaseInvoiceRepository.updateById(
        invoice._id,
        {
          PostStatus: true,
          VoucherRef: VoucherNumber,
        },
        session,
      );

      await writeActivityLog(
        {
          userId,
          action: "Post",
          page: "Purchase",
          refNumber: VoucherNumber || invoice.PurchaseInvoice || "",
          responseStatus: 200,
        },
        session,
      );
    });

    return await purchaseInvoiceRepository.findDetailedById(invoice._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.purchaseInvoiceVoucherExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const purchaseInvoiceListService = async () => {
  return await purchaseInvoiceRepository.findAll();
};

export const purchaseInvoiceDetailService = async (purchaseInvoiceId) => {
  const raw = String(purchaseInvoiceId ?? "").trim();
  let invoice = await purchaseInvoiceRepository.findDetailedById(raw);
  // Report voucher links open /PurchaseInvoiceView/{PurchaseInvoice number}.
  if (!invoice && raw) {
    const byNumber =
      await purchaseInvoiceRepository.findByPurchaseInvoiceNumber(raw);
    if (byNumber?._id) {
      invoice = await purchaseInvoiceRepository.findDetailedById(byNumber._id);
    }
  }
  if (!invoice) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseInvoiceNotFound);
  }
  return invoice;
};

export const purchaseInvoiceVoucherService = async (voucherRef) => {
  const ref = String(voucherRef ?? "").trim();
  if (!ref) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.purchaseInvoiceVoucherRefRequired);
  }

  const voucher = await purchaseInvoiceRepository.findVoucherByNumber(ref);
  if (!voucher) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseInvoiceVoucherNotFound);
  }
  return voucher;
};

export const unpostPurchaseInvoiceService = async (data) => {
  const invoice = await purchaseInvoiceRepository.findById(
    data.purchaseInvoiceId,
  );
  if (!invoice) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.purchaseInvoiceNotFound);
  }
  if (!isRcPosted(invoice.PostStatus)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.purchaseInvoiceNotPosted,
    );
  }

  const VoucherNumber =
    invoice.VoucherRef ||
    buildPurchaseVoucherNumber(invoice.PurchaseInvoice);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const linkedRc = await findLinkedRc(invoice, session);
      if (String(invoice.RCNumber ?? "").trim() && !linkedRc) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.rcNotFound);
      }
      if (linkedRc?._id) {
        await setRcPostStatusById(linkedRc._id, true, session);
      }

      await purchaseInvoiceRepository.deleteVoucherByNumber(
        VoucherNumber,
        session,
      );
      // null set mat karo — field hatao, warna unique index dubara null peetega
      await purchaseInvoiceRepository.updateById(
        invoice._id,
        {
          $set: { PostStatus: false },
          $unset: { VoucherRef: "" },
        },
        session,
      );
    });

    return await purchaseInvoiceRepository.findDetailedById(invoice._id);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};
