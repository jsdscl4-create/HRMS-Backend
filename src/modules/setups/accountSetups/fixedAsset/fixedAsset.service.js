import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { isMonthClosed } from "../../../../utils/closeMonth.js";
import { money } from "../../../../utils/number.js";
import {
  getNextReceiptVoucherNumber,
  getReceiptMonthPrefix,
} from "../../../../utils/voucherCode.js";
import { JournalVoucherRepository } from "../../../transactions/journalVoucher/journalVoucher.repository.js";
import { FixedAssetRepository } from "./fixedAsset.repository.js";

const repo = new FixedAssetRepository();
const jvRepo = new JournalVoucherRepository();

const num = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const round2 = (value) => Math.round(num(value) * 100) / 100;

const idOf = (value) => {
  if (!value) return "";
  if (typeof value === "object") return String(value._id || value.id || "");
  return String(value);
};

const normalizePostingDate = (value) => {
  const day = String(value ?? "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.fixedAssetPostingDateRequired || "Posting date is required",
    );
  }
  return day;
};

const monthKey = (ymd) => String(ymd || "").slice(0, 7);

/** Period amount capped so book value never drops below salvage. */
export const computePostableDepreciation = (asset) => {
  const cost = num(asset?.PurchaseCost);
  const salvage = num(asset?.SalvageValue);
  const accum = num(asset?.AccumulatedDepreciation);
  const book = num(
    asset?.BookValue != null ? asset.BookValue : Math.max(cost - accum, 0),
  );
  let monthly = num(asset?.MonthlyDepreciation);
  if (monthly <= 0) {
    const life = num(asset?.UsefulLife);
    const months = life * 12;
    const depreciable = Math.max(cost - salvage, 0);
    monthly = months > 0 && depreciable > 0 ? depreciable / months : 0;
  }
  const maxByCost = Math.max(cost - salvage - accum, 0);
  const maxByBook = Math.max(book - salvage, 0);
  const amount = Math.min(monthly, maxByCost, maxByBook);
  return round2(Math.max(amount, 0));
};

const assertMonthOpen = async (postingDate, userId) => {
  const closeMonths = await jvRepo.findUserCloseMonths(userId);
  if (isMonthClosed(postingDate, closeMonths)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.monthIsClosed);
  }
};

const nextAssetCode = async () => {
  const last = await repo.findLastFaCode();
  const raw = String(last?.AssetCode || "");
  const match = raw.match(/^FA-(\d+)$/i);
  const lastNumber = match ? Number(match[1]) || 0 : 0;
  return `FA-${String(lastNumber + 1).padStart(6, "0")}`;
};

export const createFixedAssetService = async (body, userId) => {
  const payload = { ...body };

  let assetCode = String(payload.AssetCode || "").trim();
  if (!assetCode) {
    assetCode = await nextAssetCode();
  } else {
    const existing = await repo.findByAssetCode(assetCode);
    if (existing) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.fixedAssetCodeExists || "Asset code already exists",
      );
    }
  }
  payload.AssetCode = assetCode;

  if (
    payload.BookValue == null ||
    payload.BookValue === "" ||
    !Number.isFinite(Number(payload.BookValue))
  ) {
    payload.BookValue = num(payload.PurchaseCost);
  } else {
    payload.BookValue = num(payload.BookValue);
  }

  if (
    payload.AccumulatedDepreciation == null ||
    payload.AccumulatedDepreciation === ""
  ) {
    payload.AccumulatedDepreciation = 0;
  } else {
    payload.AccumulatedDepreciation = num(payload.AccumulatedDepreciation);
  }

  payload.PurchaseCost = num(payload.PurchaseCost);
  payload.SalvageValue = num(payload.SalvageValue);
  payload.UsefulLife = num(payload.UsefulLife);
  payload.DepreciationRate = num(payload.DepreciationRate);
  payload.AnnualDepreciation = num(payload.AnnualDepreciation);
  payload.MonthlyDepreciation = num(payload.MonthlyDepreciation);
  payload.PostedDepValue = num(payload.PostedDepValue);
  payload.Status = "Active";

  if (payload.PurchaseCost < 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.fixedAssetPurchaseCostInvalid || "Purchase cost cannot be negative",
    );
  }
  if (payload.SalvageValue > payload.PurchaseCost) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.fixedAssetSalvageInvalid ||
        "Salvage value cannot exceed purchase cost",
    );
  }

  // Empty optional refs → omit so ObjectId cast does not fail
  for (const key of [
    "Location",
    "Store",
    "Vendor",
    "DepreciationAccount",
    "AccumulatedDepreciationAccount",
  ]) {
    if (!payload[key]) delete payload[key];
  }

  try {
    const created = await repo.create(payload, userId);
    return await repo.findById(created._id);
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.fixedAssetCodeExists || "Asset code already exists",
      );
    }
    throw error;
  }
};

export const fixedAssetListService = async () => repo.findAll();

export const fixedAssetDetailService = async (id) => {
  const doc = await repo.findById(id);
  if (!doc) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.fixedAssetNotFound || "Fixed asset not found",
    );
  }
  return doc;
};

const mapDepreciationRow = (asset, postingDate) => {
  const amount = computePostableDepreciation(asset);
  const depAccountId = idOf(asset.DepreciationAccount);
  const accumAccountId = idOf(asset.AccumulatedDepreciationAccount);
  const last = String(asset.LastDepreciationDate || "").slice(0, 10);
  const alreadyPostedThisMonth =
    Boolean(postingDate) &&
    Boolean(last) &&
    monthKey(last) === monthKey(postingDate);
  const missingAccounts = !depAccountId || !accumAccountId;
  let skipReason = "";
  if (missingAccounts) {
    skipReason =
      labels.fixedAssetMissingDepAccounts ||
      "Depreciation accounts are required";
  } else if (alreadyPostedThisMonth) {
    skipReason =
      labels.fixedAssetAlreadyPostedMonth ||
      "Already posted for this month";
  } else if (amount <= 0) {
    skipReason =
      labels.fixedAssetFullyDepreciated || "No depreciable amount left";
  }
  return {
    id: String(asset._id),
    AssetCode: asset.AssetCode || "",
    AssetName: asset.AssetName || "",
    PurchaseCost: num(asset.PurchaseCost),
    SalvageValue: num(asset.SalvageValue),
    BookValue: num(asset.BookValue),
    AccumulatedDepreciation: num(asset.AccumulatedDepreciation),
    MonthlyDepreciation: num(asset.MonthlyDepreciation),
    PostAmount: amount,
    DepreciationAccount: depAccountId,
    AccumulatedDepreciationAccount: accumAccountId,
    DepreciationAccountLabel: asset.DepreciationAccount
      ? `${asset.DepreciationAccount.AccountCode || ""} - ${asset.DepreciationAccount.AccountName || ""}`.trim()
      : "",
    AccumulatedDepreciationAccountLabel: asset.AccumulatedDepreciationAccount
      ? `${asset.AccumulatedDepreciationAccount.AccountCode || ""} - ${asset.AccumulatedDepreciationAccount.AccountName || ""}`.trim()
      : "",
    LastDepreciationDate: last,
    eligible: !skipReason && amount > 0,
    skipReason,
  };
};

export const depreciationPreviewService = async ({
  postingDate,
  assetIds = [],
} = {}) => {
  const day = postingDate ? normalizePostingDate(postingDate) : "";
  const ids = (assetIds || []).filter((id) => /^[a-fA-F0-9]{24}$/.test(String(id)));
  const assets = await repo.findActiveForDepreciation(ids);
  const rows = assets.map((asset) => mapDepreciationRow(asset, day));
  const eligible = rows.filter((row) => row.eligible);
  return {
    postingDate: day,
    rows,
    totals: {
      assets: rows.length,
      eligible: eligible.length,
      amount: round2(eligible.reduce((sum, row) => sum + row.PostAmount, 0)),
    },
  };
};

export const postDepreciationService = async (body, userId) => {
  const postingDate = normalizePostingDate(body?.PostingDate || body?.postingDate);
  await assertMonthOpen(postingDate, userId);

  const ids = Array.isArray(body?.assetIds)
    ? body.assetIds.filter((id) => /^[a-fA-F0-9]{24}$/.test(String(id)))
    : [];
  const preview = await depreciationPreviewService({
    postingDate,
    assetIds: ids,
  });
  const eligible = preview.rows.filter((row) => row.eligible);
  if (!eligible.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.fixedAssetNothingToPost ||
        "No eligible assets to post depreciation",
    );
  }

  const voucherDate = new Date(`${postingDate}T00:00:00.000Z`);
  const session = await mongoose.startSession();
  let voucher;
  const updatedAssets = [];

  try {
    await session.withTransaction(async () => {
      const lines = [];
      let lineId = 1;
      for (const row of eligible) {
        const narration = `Depreciation ${row.AssetCode} ${row.AssetName}`.trim();
        lines.push({
          id: lineId++,
          Account: row.DepreciationAccount,
          Debit: row.PostAmount,
          Credit: 0,
          Narration: narration,
        });
        lines.push({
          id: lineId++,
          Account: row.AccumulatedDepreciationAccount,
          Debit: 0,
          Credit: row.PostAmount,
          Narration: narration,
        });
      }

      const TotalDebit = money(
        lines.reduce((sum, line) => sum + (Number(line.Debit) || 0), 0),
      );
      const TotalCredit = money(
        lines.reduce((sum, line) => sum + (Number(line.Credit) || 0), 0),
      );
      if (TotalDebit <= 0 || TotalDebit !== TotalCredit) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.journalVoucherBalanceInvalid || "Voucher is not balanced",
        );
      }

      const prefix = getReceiptMonthPrefix("JV", voucherDate);
      const lastNumber = await jvRepo.findLastJvNumberForMonth(prefix, session);
      const VoucherNumber = getNextReceiptVoucherNumber(
        "JV",
        voucherDate,
        lastNumber,
      );

      voucher = await jvRepo.create(
        {
          VoucherType: "JV",
          VoucherNumber,
          VoucherDate: voucherDate,
          Cheque: "",
          Remarks: `Fixed asset depreciation ${postingDate}`,
          Ref: "FA-DEP",
          status: true,
          VoucharData: lines,
          TotalDebit,
          TotalCredit,
          createdBy: userId,
        },
        session,
      );

      for (const row of eligible) {
        const nextAccum = round2(
          num(row.AccumulatedDepreciation) + row.PostAmount,
        );
        const nextBook = round2(
          Math.max(
            num(row.BookValue) - row.PostAmount,
            num(row.SalvageValue),
          ),
        );
        await repo.updateAfterDepreciation(
          row.id,
          {
            AccumulatedDepreciation: nextAccum,
            BookValue: nextBook,
            PostedDepValue: row.PostAmount,
            LastDepreciationDate: postingDate,
          },
          userId,
          session,
        );
        updatedAssets.push({
          id: row.id,
          AssetCode: row.AssetCode,
          PostAmount: row.PostAmount,
          AccumulatedDepreciation: nextAccum,
          BookValue: nextBook,
        });
      }
    });
  } finally {
    await session.endSession();
  }

  return {
    postingDate,
    voucherId: String(voucher?._id || ""),
    voucherNumber: voucher?.VoucherNumber || "",
    postedCount: updatedAssets.length,
    totalAmount: round2(
      updatedAssets.reduce((sum, row) => sum + row.PostAmount, 0),
    ),
    assets: updatedAssets,
  };
};
