import mongoose from "mongoose";
import {
  periodExpenseAccountPrefix,
} from "../../../../constants/PeriodExpense.constants.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { PeriodActivityRepository } from "../periodActivity/periodActivity.repository.js";

/**
 * Period Expense reuses Period Activity voucher month aggregation;
 * only COA resolution differs (AccountCode prefix "5").
 */
export class PeriodExpenseRepository extends PeriodActivityRepository {
  async findExpenseAccounts(prefix = periodExpenseAccountPrefix) {
    const safePrefix = String(prefix || "5").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const accounts = await ChartOfAccount.find({
      isActive: mongoose.trusted({ $ne: false }),
      AccountCode: mongoose.trusted({ $regex: `^${safePrefix}` }),
      ...notDeleted,
    })
      .select({ AccountCode: 1, AccountName: 1, Stage: 1 })
      .lean();

    accounts.sort((a, b) => {
      const numA = parseFloat(a.AccountCode) || 0;
      const numB = parseFloat(b.AccountCode) || 0;
      return numA - numB;
    });
    return accounts;
  }

  async ensureIndexes() {
    await super.ensureIndexes();
    try {
      await ChartOfAccount.collection.createIndex({ AccountCode: 1 });
    } catch {
      // Index create may race.
    }
  }
}
