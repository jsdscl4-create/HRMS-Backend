import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { isMonthClosed } from "../../../utils/closeMonth.js";
import { getNextCode } from "../../../utils/nextCode.js";
import { money } from "../../../utils/number.js";
import { idHex as idOf, toObjectId } from "../../../utils/objectId.js";
import {
  normalizeAdministrativeAccounts,
  resolveAdminAccountId,
} from "../../../utils/administrativeAccounts.js";
import { assertVoucherLinesHaveAccounts } from "../../../utils/assertAdminVoucherAccounts.js";
import { buildDistributorSalesVoucherNumber } from "../../../utils/voucherCode.js";
import { loadClientLedger } from "../../../utils/knockoff.js";
import { withComputedPriceList } from "../../../utils/priceListSchemeNet.js";
import { DistributorSaleInvoiceRepository } from "./saleInvoice.repository.js";
import { loadUserAccess } from "../../../utils/userAccess.js";
import { userStoreLocationAllowed } from "../../../utils/userStoreScope.js";
import {
  assertDistributorInUserCity,
  distributorIdsForUserCity,
} from "../../../utils/userCityScope.js";
import { Store } from "../../setups/userSetups/store/store.model.js";

const repository = new DistributorSaleInvoiceRepository();

const sumInvoiceField = (rows = [], field) =>
  money(rows.reduce((sum, row) => sum + (Number(row?.[field]) || 0), 0));

/** first matching numeric field per row, then sum */
const sumInvoiceFields = (rows = [], fields = []) =>
  money(
    rows.reduce((sum, row) => {
      for (const field of fields) {
        const n = Number(row?.[field]);
        if (Number.isFinite(n) && n !== 0) return sum + n;
      }
      for (const field of fields) {
        const n = Number(row?.[field]);
        if (Number.isFinite(n)) return sum + n;
      }
      return sum;
    }, 0),
  );

const sumInvoiceTotal = (rows = []) =>
  sumInvoiceFields(rows, [
    "netAmuntWithAdvnaceTax",
    "netAmount",
    "netAmunt",
    "ValueAfterDiscout",
    "GrossAmount",
    "Amount",
  ]);

/**
 * Purana buildDslVoucher — admin accounts se DSL lines
 * admin.Client → customers
 * admin.TradeOffer → tradeOffer
 * admin.SpecialDiscount → specialDiscount
 * admin.SpecialTO → specialTradeOffer
 * admin.TransporterPayable → admin.transporter (Admin: Transporter)
 * BTP bilty → Transporter Payable credit + DC.Transporter party
 * admin.AdvanceDisCount → distributorDiscount
 */
const buildDslVoucher = ({
  invoiceCode,
  invoiceDate,
  store,
  distributor,
  invoiceData,
  advance,
  dc,
  admin,
}) => {
  const biltyAmount = Number(dc?.BiltyAmount || 0) || 0;
  const isBtp = String(dc?.Biltytype || "")
    .trim()
    .toUpperCase() === "BTP";
  const advanceAmt = Number(advance || 0);
  const dcTransporter = idOf(dc?.Transporter);

  const Client = resolveAdminAccountId(admin, "customers");
  const TradeOffer = resolveAdminAccountId(admin, "tradeOffer");
  const SpecialDiscount = resolveAdminAccountId(admin, "specialDiscount");
  const SpecialTO = resolveAdminAccountId(admin, "specialTradeOffer");
  const salesRevenue = resolveAdminAccountId(admin, "salesRevenue");
  // Admin.transporter = Transporter Payable control account
  const TransporterPayable = resolveAdminAccountId(admin, "transporter");
  const AdvanceDisCount = resolveAdminAccountId(admin, "distributorDiscount");

  // netAmount (purana) | netAmunt (FE/DC)
  const netAmt = sumInvoiceFields(invoiceData, [
    "netAmount",
    "netAmunt",
    "ValueAfterDiscout",
  ]);
  const discountDebit = sumInvoiceField(invoiceData, "discount");
  const specialDiscountDebit = sumInvoiceField(invoiceData, "specialdiscount");
  const specialToDebit = sumInvoiceField(invoiceData, "SpecialTO");

  // Amount (purana) | GrossAmount (FE) | derive so DSL always balances
  const revenueFromLines = sumInvoiceFields(invoiceData, [
    "Amount",
    "GrossAmount",
  ]);
  const revenueDerived = money(
    netAmt + discountDebit + specialDiscountDebit + specialToDebit,
  );
  const revenueCredit =
    revenueFromLines > 0 ? revenueFromLines : revenueDerived;

  // BTP: bilty customer pe + Transporter Payable (admin.transporter) pe credit
  // non-BTP: bilty DSL mein nahi
  const btpBilty = isBtp ? biltyAmount : 0;
  const clientDebitFinal = money(netAmt - advanceAmt + btpBilty);
  const transporterCreditFinal = money(
    btpBilty > 0 && TransporterPayable ? btpBilty : 0,
  );
  const advanceDebit = money(advanceAmt);

  const need = (amt, accountId, name) => {
    if (money(amt) === 0) return;
    if (!accountId) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.distributorSaleInvoiceAdminAccountsMissing}: ${name}`,
      );
    }
  };

  need(clientDebitFinal, Client, "customers");
  need(discountDebit, TradeOffer, "tradeOffer");
  need(specialDiscountDebit, SpecialDiscount, "specialDiscount");
  need(specialToDebit, SpecialTO, "specialTradeOffer");
  need(revenueCredit, salesRevenue, "salesRevenue");
  need(transporterCreditFinal, TransporterPayable, "transporter");
  need(advanceDebit, AdvanceDisCount, "distributorDiscount");

  if (!Client) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `${labels.distributorSaleInvoiceAdminAccountsMissing}: customers`,
    );
  }

  const VoucharData = [
    {
      Account: Client,
      Debit: clientDebitFinal,
      store,
      Store: store,
      Client: distributor,
      Distrbutor: distributor,
    },
    {
      Account: TradeOffer,
      Debit: discountDebit,
      store,
      Store: store,
    },
    {
      Account: SpecialDiscount,
      Debit: specialDiscountDebit,
      store,
      Store: store,
    },
    {
      Account: SpecialTO,
      Debit: specialToDebit,
      store,
      Store: store,
    },
    {
      Account: salesRevenue,
      Credit: revenueCredit,
      store,
      Store: store,
    },
    // Transporter Payable = admin.transporter + DC Transporter party
    {
      Account: TransporterPayable,
      Credit: transporterCreditFinal,
      store,
      Store: store,
      Transporter: dcTransporter || undefined,
    },
    {
      Account: AdvanceDisCount,
      Debit: advanceDebit,
      store,
      Store: store,
    },
  ].filter(
    (item) =>
      (Number(item.Debit) || 0) !== 0 || (Number(item.Credit) || 0) !== 0,
  );

  let TotalDebit = 0;
  let TotalCredit = 0;
  for (const line of VoucharData) {
    TotalDebit += Number(line.Debit) || 0;
    TotalCredit += Number(line.Credit) || 0;
  }
  TotalDebit = money(TotalDebit);
  TotalCredit = money(TotalCredit);

  // rounding / Amount vs net+discount mismatch → adjust sales revenue credit
  const gap = money(TotalDebit - TotalCredit);
  if (gap !== 0 && salesRevenue) {
    const revLine = VoucharData.find(
      (l) => String(l.Account) === String(salesRevenue) && (l.Credit || 0) > 0,
    );
    if (revLine) {
      revLine.Credit = money((Number(revLine.Credit) || 0) + gap);
      TotalCredit = money(TotalCredit + gap);
    }
  }

  if (
    TotalDebit <= 0 ||
    TotalCredit <= 0 ||
    Math.abs(TotalDebit - TotalCredit) > 0.01
  ) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.distributorSaleInvoiceVoucherBalanceInvalid,
    );
  }

  TotalDebit = money(TotalDebit);
  TotalCredit = money(TotalCredit);

  assertVoucherLinesHaveAccounts(VoucharData);

  return {
    VoucherType: "DSL",
    VoucherNumber: buildDistributorSalesVoucherNumber(invoiceCode),
    VoucherDate: invoiceDate,
    Ref: invoiceCode,
    VoucherMainAccount: Client,
    VoucharData,
    TotalDebit,
    TotalCredit,
    status: "Post",
  };
};

export const createDistributorSaleInvoiceService = async (data, userId) => {
  const dcPreview = await repository.findDcByCode(data.DcNumber);
  if (!dcPreview) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.deliveryChallanNotFound);
  }
  const dcDate = String(dcPreview.DCDate || "").slice(0, 10);
  const dcStoreId = idOf(dcPreview.Store);
  const dcLocationId = idOf(dcPreview.Location);
  if (!dcDate || !dcStoreId) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.deliveryChallanNotFound,
    );
  }

  const access = await loadUserAccess(userId);
  const storeDoc = await Store.findById(dcStoreId).select("Location").lean();
  if (
    !userStoreLocationAllowed(access, dcStoreId, dcLocationId, storeDoc)
  ) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      labels.distributorSaleInvoiceStoreNotAllowed,
    );
  }

  // Date and store always come from the selected DC.
  data = {
    ...data,
    InvoiceDate: dcDate,
    Store: dcStoreId,
  };

  const closeMonths = await repository.findUserCloseMonths(userId);
  if (isMonthClosed(data.InvoiceDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }

  const dist = await repository.findDistributorById(data.Distrbutor);
  if (!dist) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }
  await assertDistributorInUserCity(dist, access);

  const adminRaw = await repository.findAdministrative();
  if (!adminRaw) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.distributorSaleInvoiceAdminNotFound,
    );
  }
  // Strict: only accounts saved on Administrative (no COA name-guess).
  const admin = normalizeAdministrativeAccounts(adminRaw);

  const totalFromBody = Number(data.TotalAmount);
  const TotalAmount =
    Number.isFinite(totalFromBody) && totalFromBody > 0
      ? money(totalFromBody)
      : sumInvoiceTotal(data.InvoiceData);

  const received = money(data.RecivedAmount);
  const remainingFromBody = Number(data.Remaining);
  const Remaining =
    Number.isFinite(remainingFromBody) && remainingFromBody >= 0
      ? money(remainingFromBody)
      : money(Math.max(TotalAmount - received, 0));

  const session = await mongoose.startSession();
  try {
    let createdId;
    await session.withTransaction(async () => {
      const dc = await repository.findDcByCode(data.DcNumber, session);
      if (!dc) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.deliveryChallanNotFound,
        );
      }
      if (String(idOf(dc.Distrbutor) || dc.Distrbutor) !== String(data.Distrbutor)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.deliveryChallanNotFound,
        );
      }
      if (String(idOf(dc.Store) || dc.Store) !== String(data.Store)) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.distributorSaleInvoiceStoreNotAllowed,
        );
      }
      if (dc.PostStatus === "Cancelled") {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.distributorSaleInvoiceDcCancelled,
        );
      }
      if (dc.PostStatus === "Invoiced") {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          labels.distributorSaleInvoiceDcAlreadyInvoiced,
        );
      }

      const lastCode = await repository.findLastInvoiceCode(session);
      const DitributorInvoiceCode = getNextCode(lastCode);

      const voucher = buildDslVoucher({
        invoiceCode: DitributorInvoiceCode,
        invoiceDate: data.InvoiceDate,
        store: data.Store,
        distributor: data.Distrbutor,
        invoiceData: data.InvoiceData,
        advance: data.Advance,
        dc,
        admin,
      });

      await repository.createVoucher(
        {
          ...voucher,
          Remarks: data.Remarks || "",
          createdBy: userId,
        },
        session,
      );

      const created = await repository.create(
        {
          DitributorInvoiceCode,
          InvoiceData: data.InvoiceData,
          Distrbutor: data.Distrbutor,
          Store: data.Store,
          Location: dc.Location || data.Location || undefined,
          InvoiceDate: data.InvoiceDate,
          PostStatus: "Posted",
          DcNumber: data.DcNumber,
          Advance: Number(data.Advance) || 0,
          AdvancePay: data.AdvancePay || "No",
          Remaining,
          RecivedAmount: received,
          TotalAmount,
          AddAmount: data.AddAmount || "",
          LessAmount: data.LessAmount || "",
          LessAdvanceDis: data.LessAdvanceDis || "",
          PerDiscount: data.PerDiscount || "",
          VoucherRef: voucher.VoucherNumber,
          createdBy: userId,
        },
        session,
      );

      await repository.updateDcStatusByCode(data.DcNumber, "Invoiced", session);

      createdId = created._id;
    });

    return await repository.findDetailedById(createdId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.distributorSaleInvoiceAlreadyExists,
      );
    }
    throw error;
  } finally {
    session.endSession();
  }
};

const withSaleOrderNumbers = async (rows = []) => {
  const list = Array.isArray(rows) ? rows : [];
  const dcCodes = list.map((row) => row?.DcNumber);
  const [byDc, biltyByDc] = await Promise.all([
    repository.findSaleOrderNumbersByDcCodes(dcCodes),
    repository.findDcBiltyNumbersByDcCodes(dcCodes),
  ]);
  return list.map((row) => {
    const dcCode = String(row?.DcNumber || "");
    return {
      ...row,
      SaleOrderNumbers: byDc.get(dcCode) || [],
      BiltyNumber:
        biltyByDc.get(dcCode) || String(row?.BiltyNumber || "").trim(),
    };
  });
};

export const distributorSaleInvoiceListService = async (query = {}, user) => {
  const pageRaw = query.page;
  const limitRaw = query.limit;
  const hasPaging =
    pageRaw !== undefined &&
    pageRaw !== null &&
    String(pageRaw).trim() !== "" &&
    limitRaw !== undefined &&
    limitRaw !== null &&
    String(limitRaw).trim() !== "";
  const distributorIds = await distributorIdsForUserCity(user);

  // No page/limit → full list (payment receipt picker, etc.)
  if (!hasPaging) {
    return await withSaleOrderNumbers(await repository.findAll(distributorIds));
  }

  const page = await repository.findPage({
    page: pageRaw,
    limit: limitRaw,
    search: query.search,
    distributorIds,
  });
  return {
    ...page,
    data: await withSaleOrderNumbers(page?.data),
  };
};

export const distributorSaleInvoiceByDistributorsService = async (body = {}) => {
  const distributorIds = Array.isArray(body.distributorIds)
    ? body.distributorIds
    : [];
  return await repository.findByDistributors(distributorIds);
};

export const distributorSaleInvoiceDetailService = async (invoiceId, user) => {
  const raw = String(invoiceId ?? "").trim();
  let doc = await repository.findDetailedById(raw);
  // GL / voucher links open /DistrbutorInvoiceView/{DitributorInvoiceCode}.
  if (!doc && raw) {
    const code = raw.replace(/^DSL/i, "");
    const byCode = await repository.findByInvoiceCode(code);
    if (byCode?._id) {
      doc = await repository.findDetailedById(byCode._id);
    }
  }
  if (!doc) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.distributorSaleInvoiceNotFound,
    );
  }
  if (!doc.Location && doc.DcNumber) {
    doc.Location = await repository.findDcLocationByCode(doc.DcNumber);
  }
  if (doc.DcNumber) {
    const dcBiltyNumber = await repository.findDcBiltyNumberByCode(doc.DcNumber);
    if (dcBiltyNumber) doc.BiltyNumber = dcBiltyNumber;
  }
  const distId = doc.Distrbutor?._id ?? doc.Distrbutor;
  const dist =
    doc.Distrbutor && typeof doc.Distrbutor === "object" && doc.Distrbutor.City
      ? doc.Distrbutor
      : distId
        ? await repository.findDistributorById(distId)
        : null;
  await assertDistributorInUserCity(dist, user);
  return doc;
};

export const deleteDistributorSaleInvoiceService = async (data) => {
  const session = await mongoose.startSession();
  try {
    let deletedId;
    await session.withTransaction(async () => {
      const invoice = await repository.findById(
        data.distributorSaleInvoiceId,
        session,
      );
      if (!invoice) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          labels.distributorSaleInvoiceNotFound,
        );
      }

      if (money(invoice.RecivedAmount) > 0) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.distributorSaleInvoiceCannotDeletePaid,
        );
      }

      const voucherNumber =
        String(invoice.VoucherRef || "").trim() ||
        buildDistributorSalesVoucherNumber(invoice.DitributorInvoiceCode);
      if (voucherNumber) {
        await repository.deleteVoucherByNumber(voucherNumber, session);
      }

      const dcCode = String(invoice.DcNumber || "").trim();
      if (dcCode) {
        await repository.updateDcStatusByCode(dcCode, "Delivered", session);
      }

      await repository.deleteById(invoice._id, session);
      deletedId = invoice._id;
    });
    return { _id: deletedId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  } finally {
    session.endSession();
  }
};

export const distributorLedgerService = async (distributorId, asOfDate, user) => {
  const oid = toObjectId(distributorId);
  if (!oid) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.distributorNotFound);
  }

  const dist = await repository.findDistributorById(oid);
  if (!dist) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }
  await assertDistributorInUserCity(dist, user);

  // Invoice form only needs balance — skip full entry dump (was the slow path).
  const loaded = Number(await loadClientLedger(String(oid), asOfDate));
  const totalBalance = Number.isFinite(loaded) ? loaded : 0;
  return {
    distributor: {
      _id: dist._id,
      DistrbutorSystemCode: dist.DistrbutorSystemCode,
      DistrbutorName: dist.DistrbutorName,
      CreditLimit: Number(dist.CreditLimit) || 0,
      CreditDays: Number(dist.CreditDays) || 0,
    },
    entries: [],
    totalDebit: 0,
    totalCredit: 0,
    // Debit - Credit: +lena, -advance (negative allowed)
    totalBalance,
    remainingBalance: totalBalance,
    asOf: asOfDate || null,
    entryCount: 0,
  };
};

export const distributorPriceListService = async (distributorId, user) => {
  const oid = toObjectId(distributorId);
  if (!oid) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.distributorNotFound);
  }
  const result = await repository.findPriceListByDistributor(oid);
  if (!result.distributor) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  }
  await assertDistributorInUserCity(result.distributor, user);
  // No assigned price list → still 200 so FE can fall back to product rates
  return {
    distributor: result.distributor,
    priceList: result.priceList
      ? withComputedPriceList(result.priceList)
      : null,
  };
};
