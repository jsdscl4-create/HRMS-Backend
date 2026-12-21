import mongoose from "mongoose";
import { ChartOfAccount } from "../../accountSetups/chartOfAccount/chartOfAccount.model.js";
import { AccountOpening } from "./accountOpening.model.js";
import { Store } from "../../userSetups/store/store.model.js";

const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

const withDetails = (query) =>
  query
    .populate({ path: "AccountsData.Account", model: ChartOfAccount })
    .populate({ path: "AccountsData.store", model: Store })
    .populate("createdBy", "firstname");

export class AccountOpeningRepository {
  async create(data) {
    return await AccountOpening.create({
      DateStart: data?.DateStart,
      DateEnd: data?.DateEnd,
      AccountsData: data?.AccountsData,
      Status: data?.Status,
      createdBy: data?.userId,
    });
  }

  async findById(_id) {
    return await AccountOpening.findById(_id);
  }

  async findDetailedById(_id) {
    return await withDetails(AccountOpening.findById(_id)).lean();
  }

  async findActiveByDateRange(DateStart, DateEnd) {
    return await AccountOpening.findOne({
      DateStart,
      DateEnd,
      ...notDeleted,
    });
  }

  async updateById(data) {
    return await AccountOpening.findByIdAndUpdate(
      data?._id,
      {
        DateStart: data?.DateStart,
        DateEnd: data?.DateEnd,
        AccountsData: data?.AccountsData,
        ...(data?.Status !== undefined ? { Status: data.Status } : {}),
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async replaceAccountsData(data) {
    return await AccountOpening.findByIdAndUpdate(
      data?._id,
      {
        AccountsData: data?.AccountsData,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async deleteById(data) {
    return await AccountOpening.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await withDetails(
      AccountOpening.find(notDeleted).sort({ _id: -1 }),
    ).lean();
  }
}
