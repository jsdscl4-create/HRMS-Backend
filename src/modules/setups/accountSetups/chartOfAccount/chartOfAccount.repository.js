import mongoose from "mongoose";
import UserModel from "../../../../model/user.model.js";
import { Voucher } from "../../../../model/voucher.model.js";
import { asNum, money } from "../../../../utils/number.js";
import { toObjectId } from "../../../../utils/objectId.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { AccountOpening } from "../../openings/accountOpening/accountOpening.model.js";
import { ChartOfAccount } from "./chartOfAccount.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const accountMatchIds = (accountId) => {
  const str = String(accountId || "").trim();
  if (!str) return [];
  const ids = [str];
  if (mongoose.Types.ObjectId.isValid(str)) {
    try {
      ids.push(new mongoose.Types.ObjectId(str));
    } catch {
      /* skip */
    }
  }
  return ids;
};

const amountExpr = (fieldPath) => voucherAmountExpr({
      $replaceAll: {
        input: { $toString: { $ifNull: [fieldPath, "0"] } },
        find: ",",
        replacement: "",
      },
    });

const withParents = (query) =>
  query
    .populate("Stage1")
    .populate({ path: "Stage2", populate: { path: "Stage1" } })
    .populate({
      path: "Stage3",
      populate: [
        { path: "Stage1" },
        { path: "Stage2", populate: { path: "Stage1" } },
      ],
    })
    .populate("createdBy", "firstname");

export class ChartOfAccountRepository {
  async create(data) {
    return await ChartOfAccount.create({ ...data, createdBy: data?.userId });
  }

  /**
   * Restricted users (non-empty ChartOfAccounts) must get new accounts
   * on their assignment or the setup list hides them after create.
   * Empty ChartOfAccounts = see all — do not start restricting.
   */
  async assignToUserChartOfAccounts(userId, accountId) {
    const uid = toObjectId(userId);
    const aid = toObjectId(accountId);
    if (!uid || !aid) return;
    const user = await UserModel.findById(uid).select("ChartOfAccounts").lean();
    if (!user) return;
    const list = Array.isArray(user.ChartOfAccounts) ? user.ChartOfAccounts : [];
    if (!list.length) return;
    await UserModel.updateOne(
      { _id: uid },
      { $addToSet: { ChartOfAccounts: aid } },
    );
  }

  async findById(_id) {
    const objectId = toObjectId(_id);
    if (!objectId) return null;
    return await ChartOfAccount.findById(objectId);
  }

  async findDetailedById(_id) {
    const objectId = toObjectId(_id);
    if (!objectId) return null;
    return await withParents(ChartOfAccount.findById(objectId)).lean();
  }

  async updateById(data) {
    const objectId = toObjectId(data?._id);
    if (!objectId) return null;
    return await ChartOfAccount.findByIdAndUpdate(
      objectId,
      {
        AccountName: data?.AccountName,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  /** Permanent remove from chartofaccounts collection. */
  async hardDeleteById(_id) {
    const objectId = toObjectId(_id);
    if (!objectId) return null;
    return await ChartOfAccount.findByIdAndDelete(objectId).lean();
  }

  /** Drop deleted id from every user's assigned ChartOfAccounts. */
  async pullFromUserAssignments(accountId) {
    const objectId = toObjectId(accountId);
    if (!objectId) return;
    await UserModel.updateMany(
      { ChartOfAccounts: objectId },
      { $pull: { ChartOfAccounts: objectId } },
    );
  }

  async findAll() {
    return await withParents(
      ChartOfAccount.find().sort({ createdAt: -1 }),
    ).lean();
  }

  async findStage4() {
    return await withParents(
      ChartOfAccount.find({
        Stage: "4",
        isActive: { $ne: false },
        ...notDeleted,
      }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findLastStage1() {
    return await ChartOfAccount.findOne({ Stage: "1" }).sort({ _id: -1 });
  }

  async findLastByMasterCode(masterCode) {
    return await ChartOfAccount.findOne({ masterCode }).sort({ _id: -1 });
  }

  async setActiveById({ _id, isActive, userId }) {
    const objectId = toObjectId(_id);
    if (!objectId) return null;
    return await ChartOfAccount.findByIdAndUpdate(
      objectId,
      {
        isActive: Boolean(isActive),
        createdBy: userId,
      },
      { returnDocument: 'after' },
    );
  }

  /**
   * Lifetime-style balance: open-year AccountsData + all voucher lines
   * (parity with legacy checkBalance / toggleStatus).
   */
  async getAccountBalance(accountId) {
    const matchIds = accountMatchIds(accountId);
    if (!matchIds.length) {
      return { exists: false, totalDebit: 0, totalCredit: 0, balance: 0 };
    }

    let totalDebit = 0;
    let totalCredit = 0;

    const opening =
      (await AccountOpening.findOne({
        Status: "Open",
        softDelete: mongoose.trusted({ $ne: true }),
      })
        .sort({ DateStart: -1 })
        .select({ AccountsData: 1 })
        .lean()) ||
      (await AccountOpening.findOne({
        softDelete: mongoose.trusted({ $ne: true }),
      })
        .sort({ DateStart: -1 })
        .select({ AccountsData: 1 })
        .lean());

    const openingRows = Array.isArray(opening?.AccountsData)
      ? opening.AccountsData
      : [];
    for (const row of openingRows) {
      if (!matchIds.some((id) => String(row?.Account) === String(id))) continue;
      totalDebit += asNum(row?.Debit);
      totalCredit += asNum(row?.Credit);
    }

    const voucherTotals = await Voucher.collection
      .aggregate(
        [
          { $match: { "VoucharData.Account": { $in: matchIds } } },
          { $unwind: "$VoucharData" },
          { $match: { "VoucharData.Account": { $in: matchIds } } },
          {
            $group: {
              _id: null,
              totalDebit: { $sum: amountExpr("$VoucharData.Debit") },
              totalCredit: { $sum: amountExpr("$VoucharData.Credit") },
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();

    if (voucherTotals[0]) {
      totalDebit += asNum(voucherTotals[0].totalDebit);
      totalCredit += asNum(voucherTotals[0].totalCredit);
    }

    totalDebit = money(totalDebit);
    totalCredit = money(totalCredit);
    const balance = money(totalDebit - totalCredit);

    return {
      exists: true,
      totalDebit,
      totalCredit,
      balance,
      canDeactivate: balance === 0,
    };
  }
}
